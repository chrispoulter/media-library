import { describe, expect, it, vi } from 'vitest';
import {
    selectMetadata,
    tmdbSearchUrl,
    TmdbMetadataProvider,
} from './tmdb-metadata-provider';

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

    it('prefers a matching title and year over higher-ranked results', () => {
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

    it('prefers normalized titles and original titles over the first result', () => {
        expect(
            selectMetadata(
                { kind: 'tv', name: 'Shogun', year: '2024' },
                {
                    results: [
                        {
                            name: 'Other series',
                            first_air_date: '2024-01-01',
                            poster_path: '/other.jpg',
                        },
                        {
                            name: 'Translated title',
                            original_name: 'Shōgun',
                            first_air_date: '2024-02-01',
                            poster_path: '/right.jpg',
                        },
                    ],
                }
            )?.poster
        ).toContain('/right.jpg');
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

    it('uses the highest-ranked year-compatible result when no title matches exactly', () => {
        const result = selectMetadata(
            { kind: 'movie', name: 'Dodgeball', year: '2004' },
            {
                results: [
                    {
                        title: 'Dodgeball',
                        release_date: '2020-01-01',
                        poster_path: '/wrong-year.jpg',
                    },
                    {
                        title: 'DodgeBall: A True Underdog Story',
                        release_date: '2004-06-18',
                        poster_path: '/correct.jpg',
                    },
                    {
                        title: 'Another result',
                        release_date: '2004-01-01',
                        poster_path: '/lower-ranked.jpg',
                    },
                ],
            }
        );

        expect(result?.poster).toContain('/correct.jpg');
    });

    it('uses TMDB ranking for alternate titles when the release year is unknown', () => {
        const result = selectMetadata(
            { kind: 'tv', name: 'Special Ops - Lioness' },
            {
                results: [
                    {
                        name: 'Lioness',
                        first_air_date: '2023-07-23',
                        poster_path: '/correct.jpg',
                    },
                    {
                        name: 'Other series',
                        first_air_date: '2024-01-01',
                        poster_path: '/lower-ranked.jpg',
                    },
                ],
            }
        );

        expect(result?.poster).toContain('/correct.jpg');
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
