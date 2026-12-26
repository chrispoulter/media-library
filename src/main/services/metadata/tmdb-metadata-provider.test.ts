import { describe, expect, it, vi } from 'vitest';
import {
    selectMetadata,
    tmdbSearchUrl,
    TmdbMetadataProvider,
} from './tmdb-metadata-provider';
import { parseMovie } from '../media-scanner';

describe('TMDB search', () => {
    it('uses the primary movie release year and encodes the title', () => {
        const url = tmdbSearchUrl({
            kind: 'movie',
            name: 'Wonder Woman 1984',
            year: '2020',
        });

        expect(url.pathname).toBe('/3/search/movie');
        expect(url.searchParams.get('query')).toBe('Wonder Woman 1984');
        expect(url.searchParams.get('primary_release_year')).toBe('2020');
        expect(url.searchParams.has('year')).toBe(false);
    });

    it('uses the TV premiere year, not the year of any episode', () => {
        const url = tmdbSearchUrl({
            kind: 'tv',
            name: 'The Office',
            year: '2005',
        });

        expect(url.pathname).toBe('/3/search/tv');
        expect(url.searchParams.get('first_air_date_year')).toBe('2005');
        expect(url.searchParams.has('year')).toBe(false);
    });

    it('does not send a year when it is unknown', () => {
        expect([
            ...tmdbSearchUrl({ kind: 'tv', name: '24' }).searchParams,
        ]).toEqual([['query', '24']]);
    });

    it('rejects the first result when its year or title is wrong', () => {
        const result = selectMetadata(
            { kind: 'movie', name: 'Dune', year: '2021' },
            {
                results: [
                    {
                        title: 'Dune',
                        release_date: '1984-12-01',
                        poster_path: '/wrong.jpg',
                    },
                    {
                        title: 'Another Dune',
                        release_date: '2021-01-01',
                        poster_path: '/wrong2.jpg',
                    },
                    {
                        title: 'Dune',
                        release_date: '2021-09-01',
                        poster_path: '/right.jpg',
                    },
                ],
            }
        );

        expect(result).toEqual({
            poster: 'https://image.tmdb.org/t/p/w342/right.jpg',
            year: '2021',
        });
    });

    it('matches accented and punctuated titles and original titles', () => {
        expect(
            selectMetadata(
                { kind: 'tv', name: 'Shogun', year: '2024' },
                {
                    results: [
                        {
                            name: 'Shōgun',
                            first_air_date: '2024-02-01',
                            poster_path: '/right.jpg',
                        },
                    ],
                }
            )?.poster
        ).toContain('/right.jpg');

        expect(
            selectMetadata(
                {
                    kind: 'movie',
                    name: 'Spider-Man - Into the Spider-Verse',
                    year: '2018',
                },
                {
                    results: [
                        {
                            title: 'Spider-Man: Into the Spider-Verse',
                            release_date: '2018-12-01',
                            poster_path: '/spider.jpg',
                        },
                    ],
                }
            )?.poster
        ).toContain('/spider.jpg');
    });

    it('does not choose a wrong year and handles empty results', () => {
        expect(
            selectMetadata(
                { kind: 'tv', name: 'The Office', year: '2005' },
                {
                    results: [
                        {
                            name: 'The Office',
                            first_air_date: '2001-01-01',
                            poster_path: '/wrong.jpg',
                        },
                    ],
                }
            )
        ).toBeUndefined();

        expect(
            selectMetadata({ kind: 'movie', name: 'Unknown' }, { results: [] })
        ).toBeUndefined();
    });

    it('does not accept an unrelated result even if its release year matches', () => {
        const result = selectMetadata(
            { kind: 'movie', name: 'Dune', year: '2021' },
            { results: [{ title: 'Another Dune', release_date: '2021-01-01' }] }
        );

        expect(result).toBeUndefined();
    });

    it('does not accept an unrelated TV result when the year is unknown', () => {
        const result = selectMetadata(
            { kind: 'tv', name: 'The Office' },
            {
                results: [
                    { name: 'Office Space', first_air_date: '2024-01-01' },
                ],
            }
        );

        expect(result).toBeUndefined();
    });

    it('does not let an alternate title override a release year', () => {
        const result = selectMetadata(
            { kind: 'movie', name: 'X-Men 2', year: '2003' },
            { results: [{ title: 'X2', release_date: '2020-01-01' }] }
        );

        expect(result).toBeUndefined();
    });

    // Known alternate titles must still match even when TMDB ranks another result first.
    it.each([
        ['12 Monkeys.mp4', 'Twelve Monkeys', '1995'],
        [
            'Indiana Jones and the Raiders of the Lost Ark.mp4',
            'Raiders of the Lost Ark',
            '1981',
        ],
        ["John Carpenter's Vampires.mp4", 'Vampires', '1998'],
        ['Mulholland Dr.mp4', 'Mulholland Drive', '2001'],
        ['Star Wars - A New Hope.mkv', 'Star Wars', '1977'],
        [
            'Star Wars - Attack of the Clones.mkv',
            'Star Wars: Episode II - Attack of the Clones',
            '2002',
        ],
        ['Star Wars - Return of the Jedi.mkv', 'Return of the Jedi', '1983'],
        [
            'Star Wars - Revenge of the Sith.mkv',
            'Star Wars: Episode III - Revenge of the Sith',
            '2005',
        ],
        [
            'Star Wars - The Empire Strikes Back.mkv',
            'The Empire Strikes Back',
            '1980',
        ],
        [
            'Star Wars - The Phantom Menace.mkv',
            'Star Wars: Episode I - The Phantom Menace',
            '1999',
        ],
        ['Super Mario Bros Movie.mkv', 'The Super Mario Bros. Movie', '2023'],
        ['X-Men 2 (2003).mp4', 'X2', '2003'],
    ])('matches known alternate title for %s', (filename, title, year) => {
        const item = { kind: 'movie' as const, ...parseMovie(filename) };

        const result = selectMetadata(item, {
            results: [
                {
                    title: 'Other result',
                    release_date: year + '-01-01',
                    poster_path: '/other.jpg',
                },
                {
                    title,
                    release_date: year + '-01-01',
                    poster_path: '/correct.jpg',
                },
            ],
        });

        expect(result?.poster).toBe(
            'https://image.tmdb.org/t/p/w342/correct.jpg'
        );
    });
});

describe('TMDB metadata provider', () => {
    it('requests metadata using the configured credential', async () => {
        const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
            new Response(
                JSON.stringify({
                    results: [
                        {
                            title: 'Dune',
                            release_date: '2021-01-01',
                            poster_path: '/dune.jpg',
                        },
                    ],
                })
            )
        );

        const provider = new TmdbMetadataProvider(fetcher);
        const item = { kind: 'movie' as const, name: 'Dune', year: '2021' };

        expect(
            await provider.search(
                item,
                'test-token',
                new AbortController().signal
            )
        ).toEqual({
            poster: 'https://image.tmdb.org/t/p/w342/dune.jpg',
            year: '2021',
        });

        expect(fetcher).toHaveBeenCalledExactlyOnceWith(
            tmdbSearchUrl(item),
            expect.objectContaining({
                headers: {
                    Authorization: 'Bearer test-token',
                    Accept: 'application/json',
                },
            })
        );

        expect(
            provider.posterFilename('https://image.tmdb.org/t/p/w342/dune.jpg')
        ).toBe('dune.jpg');
        expect(
            provider.posterFilename('https://example.com/dune.jpg')
        ).toBeUndefined();
    });

    it('reports authentication and rate limit failures without continuing the refresh', async () => {
        const fetcher = vi
            .fn<typeof fetch>()
            .mockResolvedValue(new Response(null, { status: 429 }));
        const provider = new TmdbMetadataProvider(fetcher);

        await expect(
            provider.search(
                { kind: 'tv', name: 'Example' },
                'test-token',
                new AbortController().signal
            )
        ).rejects.toMatchObject({ status: 429, stopRefresh: true });
    });
});
