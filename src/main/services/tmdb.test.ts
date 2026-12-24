import { describe, expect, it } from 'vitest';
import { selectMetadata, tmdbSearchUrl } from './tmdb';

describe('TMDB search', () => {
  it('uses the primary movie release year and encodes the title', () => {
    const url = tmdbSearchUrl({ kind: 'movie', name: 'Wonder Woman 1984', year: '2020' });
    expect(url.pathname).toBe('/3/search/movie');
    expect(url.searchParams.get('query')).toBe('Wonder Woman 1984');
    expect(url.searchParams.get('primary_release_year')).toBe('2020');
    expect(url.searchParams.has('year')).toBe(false);
  });

  it('uses the TV premiere year, not the year of any episode', () => {
    const url = tmdbSearchUrl({ kind: 'tv', name: 'The Office', year: '2005' });
    expect(url.pathname).toBe('/3/search/tv');
    expect(url.searchParams.get('first_air_date_year')).toBe('2005');
    expect(url.searchParams.has('year')).toBe(false);
  });

  it('does not send a year when it is unknown', () => {
    expect([...tmdbSearchUrl({ kind: 'tv', name: '24' }).searchParams]).toEqual([['query', '24']]);
  });

  it('rejects the first result when its year or title is wrong', () => {
    const result = selectMetadata(
      { kind: 'movie', name: 'Dune', year: '2021' },
      {
        results: [
          { title: 'Dune', release_date: '1984-12-01', poster_path: '/wrong.jpg' },
          { title: 'Another Dune', release_date: '2021-01-01', poster_path: '/wrong2.jpg' },
          { title: 'Dune', release_date: '2021-09-01', poster_path: '/right.jpg' },
        ],
      },
    );
    expect(result).toEqual({ poster: 'https://image.tmdb.org/t/p/w342/right.jpg', year: '2021' });
  });

  it('matches accented and punctuated titles and original titles', () => {
    expect(
      selectMetadata(
        { kind: 'tv', name: 'Shogun', year: '2024' },
        {
          results: [{ name: 'Shōgun', first_air_date: '2024-02-01', poster_path: '/right.jpg' }],
        },
      )?.poster,
    ).toContain('/right.jpg');
    expect(
      selectMetadata(
        { kind: 'movie', name: 'Spider-Man - Into the Spider-Verse', year: '2018' },
        {
          results: [
            {
              title: 'Spider-Man: Into the Spider-Verse',
              release_date: '2018-12-01',
              poster_path: '/spider.jpg',
            },
          ],
        },
      )?.poster,
    ).toContain('/spider.jpg');
  });

  it('does not choose a wrong year or unrelated ambiguous results', () => {
    expect(
      selectMetadata(
        { kind: 'tv', name: 'The Office', year: '2005' },
        {
          results: [
            { name: 'The Office', first_air_date: '2001-01-01', poster_path: '/wrong.jpg' },
          ],
        },
      ),
    ).toBeUndefined();
    expect(
      selectMetadata(
        { kind: 'tv', name: 'Unknown' },
        {
          results: [{ name: 'Unrelated A' }, { name: 'Unrelated B' }],
        },
      ),
    ).toBeUndefined();
  });
});
