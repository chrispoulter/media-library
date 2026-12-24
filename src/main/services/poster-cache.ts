import { randomUUID } from 'node:crypto';
import {
    lstat,
    mkdir,
    readFile,
    rename,
    rm,
    writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { log } from '../infrastructure/logger';
import type { MetadataProvider } from './metadata/metadata-provider';

export const posterScheme = 'media-poster';

const maxBytes = 5 * 1024 * 1024;

const imageTypes = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
} as const;

type ImageExtension = keyof typeof imageTypes;

function safeFilename(name: string | undefined) {
    const match = /^([a-z0-9_-][\w.-]{0,180})\.(jpg|png|webp)$/i.exec(
        name ?? ''
    );

    if (
        !match ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(match[1])
    ) {
        return undefined;
    }

    return {
        name: match[0],
        extension: match[2].toLowerCase() as ImageExtension,
    };
}

function isImage(bytes: Buffer, extension: ImageExtension) {
    switch (extension) {
        case 'jpg':
            return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
        case 'png':
            return bytes
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        case 'webp':
            return (
                bytes.toString('ascii', 0, 4) === 'RIFF' &&
                bytes.toString('ascii', 8, 12) === 'WEBP'
            );
    }
}

async function readImage(response: Response, extension: ImageExtension) {
    const type = response.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase();
    const length = Number(response.headers.get('content-length'));

    if (
        !response.ok ||
        type !== imageTypes[extension] ||
        length > maxBytes ||
        !response.body
    ) {
        await response.body?.cancel();
        throw new Error('Invalid poster response.');
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                break;
            }

            size += value.byteLength;

            if (size > maxBytes) {
                throw new Error('Poster exceeds the maximum image size.');
            }

            chunks.push(value);
        }
    } finally {
        await reader.cancel();
        reader.releaseLock();
    }

    const bytes = Buffer.concat(chunks);

    if (!isImage(bytes, extension)) {
        throw new Error('Invalid poster image.');
    }

    return bytes;
}

export class PosterCache {
    private readonly directory: string;

    constructor(
        root: string,
        private readonly provider: Pick<
            MetadataProvider,
            'info' | 'posterFilename'
        >,
        private readonly fetcher: typeof fetch = fetch
    ) {
        if (!/^[a-z][a-z0-9-]*$/.test(provider.info.id)) {
            throw new Error('Invalid metadata provider ID.');
        }

        this.directory = join(root, provider.info.id);
    }

    private localUrl(name: string) {
        return `${posterScheme}://cache/${this.provider.info.id}/${name}`;
    }

    private async hasFile(name: string) {
        try {
            const info = await lstat(join(this.directory, name));

            return info.isFile() && info.size > 0 && info.size <= maxBytes;
        } catch {
            return false;
        }
    }

    async get(url: string) {
        const file = safeFilename(this.provider.posterFilename(url));

        if (file && (await this.hasFile(file.name))) {
            return this.localUrl(file.name);
        }

        return undefined;
    }

    async download(url: string, signal: AbortSignal) {
        signal.throwIfAborted();

        const file = safeFilename(this.provider.posterFilename(url));

        if (!file) {
            throw new Error('Invalid provider poster URL.');
        }

        if (await this.hasFile(file.name)) {
            return this.localUrl(file.name);
        }

        const startedAt = Date.now();

        const response = await this.fetcher(url, {
            redirect: 'error',
            signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });

        const bytes = await readImage(response, file.extension);

        signal.throwIfAborted();
        await mkdir(this.directory, { recursive: true });

        const temporary = join(
            this.directory,
            file.name + '.' + randomUUID() + '.tmp'
        );

        try {
            await writeFile(temporary, bytes, { flag: 'wx' });
            signal.throwIfAborted();
            await rename(temporary, join(this.directory, file.name));
        } finally {
            await rm(temporary, { force: true });
        }

        log.info('Metadata poster downloaded', {
            provider: this.provider.info.id,
            poster: file.name,
            bytes: bytes.length,
            elapsedMs: Date.now() - startedAt,
        });

        return this.localUrl(file.name);
    }

    async serve(url: string) {
        const prefix = `${posterScheme}://cache/${this.provider.info.id}/`;
        const file = url.startsWith(prefix)
            ? safeFilename(url.slice(prefix.length))
            : undefined;

        if (!file || !(await this.hasFile(file.name))) {
            return new Response(null, { status: 404 });
        }

        try {
            const { extension } = file;
            const bytes = await readFile(join(this.directory, file.name));

            if (bytes.length > maxBytes || !isImage(bytes, extension)) {
                return new Response(null, { status: 404 });
            }

            return new Response(new Uint8Array(bytes), {
                headers: {
                    'Content-Type': imageTypes[extension],
                    'X-Content-Type-Options': 'nosniff',
                },
            });
        } catch {
            return new Response(null, { status: 404 });
        }
    }
}
