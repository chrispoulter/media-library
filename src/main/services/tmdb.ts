import { z } from 'zod';
import type { MediaItem, Metadata } from '../../shared/library';

const candidateSchema = z.object({
  title: z.string().optional(),
  original_title: z.string().optional(),
  name: z.string().optional(),
  original_name: z.string().optional(),
  release_date: z.string().nullable().optional(),
  first_air_date: z.string().nullable().optional(),
  poster_path: z.string().nullable().optional(),
  overview: z.string().nullable().optional(),
});
const responseSchema = z.object({ results: z.array(z.unknown()) });
type Candidate = z.infer<typeof candidateSchema>;
type SearchItem = Pick<MediaItem, 'kind' | 'name' | 'year'>;
const normalise = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '');
const releaseYear = (item: SearchItem, candidate: Candidate) =>
  (item.kind === 'movie' ? candidate.release_date : candidate.first_air_date)?.slice(0, 4);

export function tmdbSearchUrl(item: SearchItem) {
  const url = new URL(
    `https://api.themoviedb.org/3/search/${item.kind === 'movie' ? 'movie' : 'tv'}`,
  );
  url.searchParams.set('query', item.name);
  if (item.year)
    url.searchParams.set(
      item.kind === 'movie' ? 'primary_release_year' : 'first_air_date_year',
      item.year,
    );
  return url;
}

// Prefer a matching title and release year over the API's ranking. Unique alternative
// title matches are accepted, but ambiguous unrelated results should not get a poster.
export function selectMetadata(item: SearchItem, response: unknown): Metadata | undefined {
  const parsed = responseSchema.parse(response);
  const results = parsed.results
    .flatMap((candidate) => {
      const result = candidateSchema.safeParse(candidate);
      return result.success ? [result.data] : [];
    })
    .filter((candidate) => !item.year || releaseYear(item, candidate) === item.year);
  const name = normalise(item.name);
  const exact = results.find((candidate) =>
    (item.kind === 'movie'
      ? [candidate.title, candidate.original_title]
      : [candidate.name, candidate.original_name]
    ).some((title) => title && normalise(title) === name),
  );
  const selected = exact ?? (results.length === 1 ? results[0] : undefined);
  if (!selected) return undefined;
  const poster =
    selected.poster_path && /^\/[\w.-]+\.(?:jpg|png|webp)$/i.test(selected.poster_path)
      ? 'https://image.tmdb.org/t/p/w342' + selected.poster_path
      : undefined;
  const year = releaseYear(item, selected);
  return {
    ...(poster ? { poster } : {}),
    ...(selected.overview ? { overview: selected.overview } : {}),
    ...(year ? { year } : {}),
  };
}
