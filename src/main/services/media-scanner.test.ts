import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../shared/settings';
import { isWithin, parseMovie, parseEpisode, scanMedia } from './media-scanner';

describe('media scanner', () => {
    it('parses movie and episode filenames', () => {
        expect(parseMovie('Example.Movie.2024.1080p.mkv')).toEqual({
            name: 'Example Movie',
            year: '2024',
        });

        expect(
            parseEpisode(join('tv', 'My.Show.S02E03.The.Return.mkv'), 'tv')
        ).toEqual({
            show: 'My Show',
            season: 2,
            episode: 3,
            name: 'The Return',
        });

        expect(
            parseEpisode(join('tv', 'My Show', 'Season 1', 'S01E01.mkv'), 'tv')
                ?.show
        ).toBe('My Show');

        expect(parseEpisode('not-an-episode.mkv', 'tv')).toBeUndefined();
    });

    it('preserves numeric titles and extracts the final year', () => {
        expect(parseMovie('2001 - A Space Odyssey (1968).mkv')).toEqual({
            name: '2001 - A Space Odyssey',
            year: '1968',
        });

        expect(parseMovie('Wonder Woman 1984 (2020).mkv')).toEqual({
            name: 'Wonder Woman 1984',
            year: '2020',
        });

        expect(parseMovie('Blade Runner 2049 (2017).mkv')).toEqual({
            name: 'Blade Runner 2049',
            year: '2017',
        });

        expect(parseMovie('1984 (1984).mkv')).toEqual({
            name: '1984',
            year: '1984',
        });

        expect(parseMovie('2001.mkv')).toEqual({ name: '2001' });

        expect(parseMovie('Wonder.Woman.1984.2020.1080p.mkv')).toEqual({
            name: 'Wonder Woman 1984',
            year: '2020',
        });
    });

    it('parses TV premiere years from filenames or matching show folders', () => {
        expect(
            parseEpisode(join('tv', 'The Office (2005) S01E01.mkv'), 'tv')
        ).toMatchObject({
            show: 'The Office',
            year: '2005',
            season: 1,
            episode: 1,
        });

        expect(
            parseEpisode(
                join('tv', 'T', 'The Office (2001)', 'Season 1', 'S01E01.mkv'),
                'tv'
            )
        ).toMatchObject({
            show: 'The Office',
            year: '2001',
            season: 1,
            episode: 1,
        });

        expect(
            parseEpisode(
                join(
                    'tv',
                    'The Office (2005)',
                    'Season 1',
                    'The Office - S01E01.mkv'
                ),
                'tv'
            )
        ).toMatchObject({
            show: 'The Office',
            year: '2005',
            season: 1,
            episode: 1,
        });

        expect(parseEpisode('24 S01E01.mkv', 'tv')?.show).toBe('24');
    });

    it('rejects paths outside the selected directory', () => {
        expect(
            isWithin(
                join('root', 'media'),
                join('root', 'media-other', 'file.mkv')
            )
        ).toBe(false);

        expect(
            isWithin(join('root', 'media'), join('root', 'media', 'file.mkv'))
        ).toBe(true);
    });

    it('recursively discovers videos, groups episodes, and reports missing folders', async () => {
        const root = await mkdtemp(join(tmpdir(), 'media-scan-'));

        try {
            const moviesDirectory = join(root, 'movies');
            const tvShowsDirectory = join(root, 'tv');

            await mkdir(join(moviesDirectory, 'nested'), { recursive: true });
            await mkdir(tvShowsDirectory);
            await writeFile(
                join(moviesDirectory, 'nested', 'Example.Movie.2024.mkv'),
                ''
            );
            await writeFile(join(moviesDirectory, 'notes.txt'), '');
            await writeFile(join(tvShowsDirectory, 'Show.S02E01.mkv'), '');
            await writeFile(join(tvShowsDirectory, 'Show.S01E02.mp4'), '');
            await writeFile(join(tvShowsDirectory, 'unrecognised.mp4'), '');
            await writeFile(
                join(tvShowsDirectory, 'The Office (2001) S01E01.mkv'),
                ''
            );
            await writeFile(
                join(tvShowsDirectory, 'The Office (2005) S01E01.mkv'),
                ''
            );

            const result = await scanMedia(
                { ...defaultSettings, moviesDirectory, tvShowsDirectory },
                new AbortController().signal
            );

            expect(result.items).toHaveLength(4);
            expect(result.files.size).toBe(5);
            expect(result.warnings).toHaveLength(1);

            const movie = result.items.find((item) => item.kind === 'movie');
            const show = result.items.find(
                (item) => item.kind === 'tv' && item.name === 'Show'
            );

            expect(movie).toMatchObject({
                filePath: await realpath(
                    join(moviesDirectory, 'nested', 'Example.Movie.2024.mkv')
                ),
            });
            expect(
                show?.kind === 'tv' &&
                    show.episodes.map((episode) => episode.filePath)
            ).toEqual([
                await realpath(join(tvShowsDirectory, 'Show.S01E02.mp4')),
                await realpath(join(tvShowsDirectory, 'Show.S02E01.mkv')),
            ]);

            expect(
                result.items
                    .filter((item) => item.name === 'The Office')
                    .map((item) => item.year)
                    .sort()
            ).toEqual(['2001', '2005']);
            expect(
                show?.kind === 'tv' &&
                    show.episodes.map((episode) => episode.season)
            ).toEqual([1, 2]);

            const missing = await scanMedia(
                { ...defaultSettings, moviesDirectory: join(root, 'missing') },
                new AbortController().signal
            );

            expect(missing.warnings).toHaveLength(1);
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });
});
