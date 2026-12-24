import { createHash } from 'node:crypto';
import { readdir, realpath, stat } from 'node:fs/promises';
import {
    basename,
    dirname,
    extname,
    isAbsolute,
    join,
    relative,
    sep,
} from 'node:path';
import type { Episode, MediaItem, Movie, Show } from '../../shared/library';
import type { Settings } from '../../shared/settings';

const extensions = new Set([
    '.mp4',
    '.mkv',
    '.avi',
    '.mov',
    '.wmv',
    '.m4v',
    '.webm',
    '.mpg',
    '.mpeg',
    '.ts',
    '.m2ts',
]);

export const isVideo = (file: string) =>
    extensions.has(extname(file).toLowerCase());

const id = (value: string) =>
    createHash('sha256').update(value).digest('hex').slice(0, 32);

const clean = (value: string) =>
    value.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();

const release =
    /(?:\s|^)(?:2160p|1080p|720p|480p|4k|bluray|brrip|web[- ]?dl|webrip|hdtv|x264|x265|hevc)(?:\s|$).*/i;

function splitTitle(value: string): { name: string; year?: string } {
    const cleaned = clean(value)
        .replace(/\s*[-–—]+\s*$/, '')
        .trim();

    const stem = cleaned.replace(release, '').trim();

    // Prefer the final, explicit release year, rather than numbers in a title.
    const explicit =
        /^(.+?)\s*(?:\(((?:18|19|20)\d{2})\)|\[((?:18|19|20)\d{2})\])$/.exec(
            stem
        );

    if (explicit) {
        return { name: explicit[1].trim(), year: explicit[2] ?? explicit[3] };
    }

    // A bare trailing year is common in dot-separated release filenames.
    const bare = /^(.+?)\s+((?:18|19|20)\d{2})$/.exec(stem);

    if (bare && Number(bare[2]) <= new Date().getFullYear() + 1) {
        return { name: bare[1].trim(), year: bare[2] };
    }

    return { name: stem || cleaned };
}

export function parseMovie(file: string) {
    return splitTitle(basename(file, extname(file)));
}

export function parseEpisode(file: string, root: string) {
    const stem = clean(basename(file, extname(file)));

    const match =
        /^(.*?)\s*(?:s(\d{1,3})\s*e(\d{1,3})|(\d{1,3})x(\d{1,3}))(?:\b|(?=e\d))/i.exec(
            stem
        );

    if (!match) {
        return undefined;
    }

    const parts = relative(root, dirname(file)).split(sep).filter(Boolean);

    const folder = parts.findLast(
        (p) => !/^(?:season|series|s)\s*\d+$/i.test(p)
    );

    const title = match[1].trim() || folder;

    if (!title) {
        return undefined;
    }

    const parsed = splitTitle(title);

    const folderTitle = folder && splitTitle(folder);

    const year =
        parsed.year ??
        (folderTitle &&
        folderTitle.name.toLowerCase() === parsed.name.toLowerCase()
            ? folderTitle.year
            : undefined);

    return {
        show: parsed.name,
        ...(year ? { year } : {}),
        season: Number(match[2] ?? match[4]),
        episode: Number(match[3] ?? match[5]),
        name:
            stem
                .slice(match[0].length)
                .replace(/^[-\s]+/, '')
                .replace(release, '')
                .trim() || stem,
    };
}

export interface Playable {
    path: string;
    root: string;
}

export function isWithin(root: string, file: string) {
    const rel = relative(root, file);

    return (
        rel !== '' &&
        rel !== '..' &&
        !rel.startsWith('..' + sep) &&
        !isAbsolute(rel)
    );
}

export async function scanMedia(settings: Settings, signal: AbortSignal) {
    const items: MediaItem[] = [];

    const files = new Map<string, Playable>();

    const warnings: string[] = [];

    const shows = new Map<string, Show>();

    for (const [kind, configured] of [
        ['movie', settings.moviesDirectory],
        ['tv', settings.tvShowsDirectory],
    ] as const) {
        if (!configured) {
            continue;
        }

        let root: string;

        try {
            root = await realpath(configured);
        } catch {
            warnings.push(
                `${kind === 'movie' ? 'Movies' : 'TV shows'} folder is unavailable.`
            );
            continue;
        }

        const pending = [root];

        let skipped = 0;

        let unrecognised = 0;

        while (pending.length) {
            signal.throwIfAborted();

            const folder = pending.pop()!;

            try {
                for (const entry of await readdir(folder, {
                    withFileTypes: true,
                })) {
                    signal.throwIfAborted();

                    const path = join(folder, entry.name);

                    if (entry.isSymbolicLink()) {
                        continue;
                    }

                    if (entry.isDirectory()) {
                        pending.push(path);
                        continue;
                    }

                    if (!entry.isFile() || !isVideo(path)) {
                        continue;
                    }

                    try {
                        const actual = await realpath(path);

                        if (!isWithin(root, actual)) {
                            continue;
                        }

                        const info = await stat(actual);

                        if (!info.isFile()) {
                            continue;
                        }

                        const mediaId = id(kind + ':' + actual);

                        const addedAt = info.mtimeMs;

                        if (kind === 'movie') {
                            const movie: Movie = {
                                id: mediaId,
                                kind,
                                addedAt,
                                filePath: actual,
                                ...parseMovie(path),
                            };

                            items.push(movie);
                        } else {
                            const parsed = parseEpisode(path, root);

                            if (!parsed) {
                                unrecognised++;
                                continue;
                            }

                            const key = JSON.stringify([
                                parsed.show.toLowerCase(),
                                parsed.year,
                            ]);

                            let show = shows.get(key);

                            if (!show) {
                                show = {
                                    id: id('show:' + key),
                                    kind,
                                    name: parsed.show,
                                    year: parsed.year,
                                    addedAt,
                                    episodes: [],
                                };
                                shows.set(key, show);
                            }

                            const episode: Episode = {
                                id: mediaId,
                                name: parsed.name,
                                filePath: actual,
                                season: parsed.season,
                                episode: parsed.episode,
                                addedAt,
                            };

                            show.episodes.push(episode);
                            show.addedAt = Math.max(show.addedAt, addedAt);
                        }

                        files.set(mediaId, { path: actual, root });
                    } catch {
                        skipped++;
                    }
                }
            } catch {
                signal.throwIfAborted();
                skipped++;
            }
        }

        if (skipped) {
            warnings.push(
                `${skipped} inaccessible files or folders were skipped.`
            );
        }

        if (unrecognised) {
            warnings.push(
                `${unrecognised} TV files did not contain a supported episode number (S01E01 or 1x01).`
            );
        }
    }

    for (const show of shows.values()) {
        show.episodes.sort(
            (a, b) =>
                a.season - b.season ||
                a.episode - b.episode ||
                a.name.localeCompare(b.name)
        );
        items.push(show);
    }

    items.sort((a, b) => a.name.localeCompare(b.name));

    return { items, files, warnings };
}
