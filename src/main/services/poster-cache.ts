import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const posterScheme = 'media-poster';

const maxBytes = 5 * 1024 * 1024;

const imageTypes = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;

type ImageExtension = keyof typeof imageTypes;

function remoteFilename(url: string) {
  const match = /^https:\/\/image\.tmdb\.org\/t\/p\/w342\/[\w.-]+\.(jpg|png|webp)$/i.exec(url);

  if (!match) {
    return undefined;
  }

  const extension = match[1].toLowerCase() as ImageExtension;
  const hash = createHash('sha256').update(url).digest('hex');

  return { name: hash + '.' + extension, extension };
}

function localUrl(name: string) {
  return `${posterScheme}://cache/${name}`;
}

function isImage(bytes: Buffer, extension: ImageExtension) {
  switch (extension) {
    case 'jpg':
      return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    case 'png':
      return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case 'webp':
      return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  }
}

async function readImage(response: Response, extension: ImageExtension) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const length = Number(response.headers.get('content-length'));

  if (!response.ok || type !== imageTypes[extension] || length > maxBytes || !response.body) {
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
  constructor(
    private readonly directory: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  private async hasFile(name: string) {
    try {
      const info = await lstat(join(this.directory, name));

      return info.isFile() && info.size > 0 && info.size <= maxBytes;
    } catch {
      return false;
    }
  }

  async get(url: string) {
    const file = remoteFilename(url);

    if (file && (await this.hasFile(file.name))) {
      return localUrl(file.name);
    }

    return undefined;
  }

  async download(url: string, signal: AbortSignal) {
    signal.throwIfAborted();

    const file = remoteFilename(url);

    if (!file) {
      throw new Error('Invalid TMDB poster URL.');
    }

    if (await this.hasFile(file.name)) {
      return localUrl(file.name);
    }

    const response = await this.fetcher(url, {
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });

    const bytes = await readImage(response, file.extension);

    signal.throwIfAborted();
    await mkdir(this.directory, { recursive: true });

    const temporary = join(this.directory, file.name + '.' + randomUUID() + '.tmp');

    try {
      await writeFile(temporary, bytes, { flag: 'wx' });
      signal.throwIfAborted();
      await rename(temporary, join(this.directory, file.name));
    } finally {
      await rm(temporary, { force: true });
    }

    return localUrl(file.name);
  }

  async serve(url: string) {
    const match = /^media-poster:\/\/cache\/([a-f0-9]{64}\.(jpg|png|webp))$/.exec(url);

    if (!match || !(await this.hasFile(match[1]))) {
      return new Response(null, { status: 404 });
    }

    try {
      const extension = match[2] as ImageExtension;
      const bytes = await readFile(join(this.directory, match[1]));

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
