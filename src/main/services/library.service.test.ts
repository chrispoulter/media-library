import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shell } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryChange, MediaItem, Metadata } from '../../shared/library';
import { defaultSettings } from '../../shared/settings';
import { scanMedia, type Playable } from './media-scanner';
import { LibraryService } from './library.service';
import { MetadataService } from './metadata/metadata.service';
import {
    MetadataRequestError,
    type MetadataProvider,
} from './metadata/metadata-provider';

vi.mock('electron', () => ({ shell: { openPath: vi.fn() } }));
vi.mock('../infrastructure/logger', () => ({
    log: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('./media-scanner', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./media-scanner')>()),
    scanMedia: vi.fn(),
}));

function movie(name: string, id = name): MediaItem {
    return {
        id,
        kind: 'movie',
        name,
        year: '2024',
        filePath: id + '.mkv',
        addedAt: 0,
    };
}

function setup(items: MediaItem[], files = new Map<string, Playable>()) {
    vi.mocked(scanMedia).mockResolvedValue({
        items,
        files,
        warnings: [],
    });

    let entries: Record<string, Metadata> = {};
    const store = {
        getEntries: () => entries,
        saveEntries: vi.fn((next: Record<string, Metadata>) => {
            entries = structuredClone(next);
        }),
        hasToken: vi.fn(() => true),
        getToken: async () => 'test-token',
        setToken: vi.fn(async () => undefined),
    };
    const provider = {
        info: { id: 'tmdb', name: 'TMDB' },
        search: vi.fn<MetadataProvider['search']>(),
        posterFilename: vi.fn((url: string) => url.split('/').at(-1)),
    };
    const posters = {
        get: vi.fn(async (_url: string) => undefined as string | undefined),
        download: vi.fn(
            async (url: string) =>
                'media-poster://cache/tmdb/' + url.split('/').at(-1)
        ),
    };
    const publish = vi.fn<(change: LibraryChange) => void>();

    const service = () =>
        new LibraryService(
            { get: () => defaultSettings },
            new MetadataService(provider, store, posters),
            publish
        );

    return { service, store, provider, posters, publish };
}

describe('library metadata refresh', () => {
    beforeEach(() => vi.clearAllMocks());

    it('skips previous searches on scan, retries missing metadata and refreshes all on request', async () => {
        const { service, provider, store } = setup([
            movie('Unknown'),
            movie('No poster'),
            movie('Known'),
        ]);
        const poster = 'https://image.tmdb.org/t/p/w342/example.png';

        provider.search
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce({ overview: 'Description' })
            .mockResolvedValueOnce({ poster });

        const initial = service();
        await initial.refresh();
        expect(Object.keys(store.getEntries())).toHaveLength(3);
        expect(initial.get().metadataStatus).toContain(
            'No matching posters: 2'
        );

        const restarted = service();
        await restarted.refresh();
        expect(provider.search).toHaveBeenCalledTimes(3);
        expect(restarted.get().items[1].overview).toBe('Description');
        expect(restarted.get().metadataStatus).toBe('');

        provider.search.mockClear();
        provider.search.mockResolvedValue({ poster });
        await restarted.refresh('missing');
        expect(provider.search.mock.calls.map(([item]) => item.name)).toEqual([
            'Unknown',
            'No poster',
        ]);
        expect(restarted.get().metadataStatus).toBe('');

        provider.search.mockClear();
        await restarted.refresh('all');
        expect(provider.search.mock.calls.map(([item]) => item.name)).toEqual([
            'Unknown',
            'No poster',
            'Known',
        ]);
    });

    it('does not cache transient errors and retries missing poster downloads without a search', async () => {
        const { service, provider, posters } = setup([
            movie('Unknown'),
            movie('Known'),
        ]);
        const url = 'https://image.tmdb.org/t/p/w342/example.png';
        provider.search
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce({ poster: url });
        posters.download.mockRejectedValueOnce(new Error('Offline'));
        const initial = service();
        await initial.refresh();
        expect(initial.get().metadataStatus).toContain(
            'Failed metadata requests: 1'
        );
        expect(initial.get().metadataStatus).toContain(
            'Failed poster downloads: 1'
        );

        provider.search.mockResolvedValueOnce(undefined);
        const restarted = service();
        await restarted.refresh('missing');
        expect(provider.search).toHaveBeenCalledTimes(3);
        expect(posters.download).toHaveBeenCalledTimes(2);
        expect(restarted.get().items[1].poster).toBe(
            'media-poster://cache/tmdb/example.png'
        );
    });

    it('flushes completed searches when the provider stops the refresh', async () => {
        const { service, provider, store } = setup([
            movie('First'),
            movie('Second'),
        ]);
        provider.search
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new MetadataRequestError(429, true));
        await service().refresh();
        expect(store.saveEntries).toHaveBeenCalledOnce();

        provider.search.mockResolvedValueOnce(undefined);
        await service().refresh();
        expect(provider.search).toHaveBeenCalledTimes(3);
    });

    it('flushes completed searches when a new scan cancels a refresh', async () => {
        const { service, provider, store } = setup([
            movie('First'),
            movie('Second'),
        ]);
        let started!: () => void;
        const waiting = new Promise<void>((resolve) => {
            started = resolve;
        });
        provider.search.mockResolvedValueOnce(undefined).mockImplementationOnce(
            async (_item, _token, signal) =>
                new Promise((_, reject) => {
                    signal.addEventListener(
                        'abort',
                        () => reject(signal.reason),
                        { once: true }
                    );
                    started();
                })
        );
        const library = service();
        const first = library.refresh();
        await waiting;
        provider.search.mockResolvedValueOnce(undefined);
        await library.refresh();
        await first;
        expect(provider.search).toHaveBeenCalledTimes(3);
        expect(store.saveEntries).toHaveBeenCalledTimes(2);
        expect(Object.keys(store.getEntries())).toHaveLength(2);
    });

    it('batches cache writes and never resends all items for unmatched-title progress', async () => {
        const { service, provider, store, publish } = setup(
            Array.from({ length: 500 }, (_, i) => movie(`Unknown ${i}`))
        );
        provider.search.mockResolvedValue(undefined);
        await service().refresh();
        expect(provider.search).toHaveBeenCalledTimes(500);
        const writes = store.saveEntries.mock.calls.length;
        expect(writes).toBeLessThanOrEqual(25);
        expect(Object.keys(store.getEntries())).toHaveLength(500);

        const itemUpdates = publish.mock.calls.filter(
            ([change]) => change.items !== undefined
        );
        expect(itemUpdates.length).toBeLessThanOrEqual(3);
        expect(itemUpdates.at(-1)?.[0].items).toHaveLength(500);
        expect(
            publish.mock.calls.some(
                ([change]) => !change.items && change.metadataStatus
            )
        ).toBe(true);

        await service().refresh();
        expect(provider.search).toHaveBeenCalledTimes(500);
        expect(store.saveEntries).toHaveBeenCalledTimes(writes);
    });

    it('retries cached poster downloads without credentials or another search', async () => {
        const { service, provider, posters, store } = setup([movie('Known')]);
        const url = 'https://image.tmdb.org/t/p/w342/example.png';
        provider.search.mockResolvedValue({ poster: url });
        posters.download.mockRejectedValueOnce(new Error('Offline'));

        const library = service();
        await library.refresh();
        store.hasToken.mockReturnValue(false);
        await library.refresh();

        expect(provider.search).toHaveBeenCalledOnce();
        expect(posters.download).toHaveBeenCalledTimes(2);
        expect(library.get().items[0].poster).toBe(
            'media-poster://cache/tmdb/example.png'
        );
    });

    it('retains metadata if a batch write fails and retries at the end of the refresh', async () => {
        const { service, provider, store } = setup(
            Array.from({ length: 27 }, (_, index) => movie(`Movie ${index}`))
        );
        provider.search.mockResolvedValue({ overview: 'Description' });
        store.saveEntries.mockImplementationOnce(() => {
            throw new Error('Disk temporarily unavailable');
        });

        const library = service();
        await library.refresh();

        expect(store.saveEntries).toHaveBeenCalledTimes(2);
        expect(Object.keys(store.getEntries())).toHaveLength(27);

        await library.refresh();
        expect(provider.search).toHaveBeenCalledTimes(27);
    });

    it('ignores late metadata from a cancelled refresh', async () => {
        const { service, provider, store } = setup([movie('Same')]);
        let finishOldSearch!: (metadata: Metadata) => void;
        let searchStarted!: () => void;
        const waiting = new Promise<void>((resolve) => {
            searchStarted = resolve;
        });

        provider.search.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finishOldSearch = resolve;
                    searchStarted();
                })
        );
        provider.search.mockResolvedValueOnce({ overview: 'New description' });

        const library = service();
        const oldRefresh = library.refresh();
        await waiting;
        await library.refresh();
        finishOldSearch({ overview: 'Late old description' });
        await oldRefresh;

        expect(library.get().items[0].overview).toBe('New description');
        expect(Object.values(store.getEntries())).toEqual([
            { overview: 'New description' },
        ]);
    });

    it('only searches once for duplicate titles and updates all copies', async () => {
        const { service, provider } = setup([
            movie('Same', 'first'),
            movie('Same', 'second'),
        ]);
        provider.search.mockResolvedValue({ overview: 'A description' });
        const library = service();
        await library.refresh();
        expect(provider.search).toHaveBeenCalledOnce();
        expect(library.get().items.map((item) => item.overview)).toEqual([
            'A description',
            'A description',
        ]);
    });
});

describe('media playback', () => {
    it('opens only existing video files inside the configured folder', async () => {
        const directory = await mkdtemp(join(tmpdir(), 'media-playback-'));

        try {
            const root = join(await realpath(directory), 'movies');
            await mkdir(root);

            const valid = join(root, 'Movie.mkv');
            const missing = join(root, 'Missing.mkv');
            const outside = join(await realpath(directory), 'Outside.mkv');
            const nonVideo = join(root, 'Document.txt');
            for (const path of [valid, outside, nonVideo]) {
                await writeFile(path, '');
            }

            const files = new Map([
                ['valid', { path: valid, root }],
                ['missing', { path: missing, root }],
                ['outside', { path: outside, root }],
                ['non-video', { path: nonVideo, root }],
            ]);
            const { service, store } = setup([], files);
            store.hasToken.mockReturnValue(false);
            vi.mocked(shell.openPath).mockClear();
            vi.mocked(shell.openPath).mockResolvedValue('');

            const library = service();
            await library.refresh();

            await library.play('valid');
            expect(shell.openPath).toHaveBeenCalledExactlyOnceWith(valid);

            for (const id of ['missing', 'outside', 'non-video', 'unknown']) {
                await expect(library.play(id)).rejects.toThrow();
            }
            expect(shell.openPath).toHaveBeenCalledOnce();
        } finally {
            await rm(directory, { recursive: true, force: true });
        }
    });
});
