import { z } from 'zod';
import { setTimeout as delay } from 'node:timers/promises';
import type { Metadata } from '../../../shared/library';
import type { MetadataProviderInfo } from '../../../shared/contracts';
import {
    MetadataRequestError,
    type MetadataProvider,
    type MetadataSearchItem,
} from './metadata-provider';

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

const normalise = (value: string) =>
    value
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^\p{L}\p{N}]/gu, '');

const releaseYear = (item: MetadataSearchItem, candidate: Candidate) =>
    (item.kind === 'movie'
        ? candidate.release_date
        : candidate.first_air_date
    )?.slice(0, 4);

export function tmdbSearchUrl(item: MetadataSearchItem) {
    const url = new URL(
        `https://api.themoviedb.org/3/search/${item.kind === 'movie' ? 'movie' : 'tv'}`
    );

    url.searchParams.set('query', item.name);

    if (item.year) {
        url.searchParams.set(
            item.kind === 'movie'
                ? 'primary_release_year'
                : 'first_air_date_year',
            item.year
        );
    }

    return url;
}

export function selectMetadata(
    item: MetadataSearchItem,
    response: unknown
): Metadata | undefined {
    const parsed = responseSchema.parse(response);

    const results = parsed.results
        .flatMap((candidate) => {
            const result = candidateSchema.safeParse(candidate);

            return result.success ? [result.data] : [];
        })
        .filter(
            (candidate) =>
                !item.year || releaseYear(item, candidate) === item.year
        );

    const name = normalise(item.name);

    const exact = results.find((candidate) =>
        (item.kind === 'movie'
            ? [candidate.title, candidate.original_title]
            : [candidate.name, candidate.original_name]
        ).some((title) => title && normalise(title) === name)
    );

    const selected = exact ?? results[0];

    if (!selected) {
        return undefined;
    }

    const poster =
        selected.poster_path &&
        /^\/[\w.-]+\.(?:jpg|png|webp)$/i.test(selected.poster_path)
            ? 'https://image.tmdb.org/t/p/w342' + selected.poster_path
            : undefined;

    const year = releaseYear(item, selected);

    return {
        ...(poster ? { poster } : {}),
        ...(selected.overview ? { overview: selected.overview } : {}),
        ...(year ? { year } : {}),
    };
}

export class TmdbMetadataProvider implements MetadataProvider {
    readonly info: MetadataProviderInfo = {
        id: 'tmdb',
        name: 'TMDB',
        attribution:
            'Movie and TV metadata from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.',
        credential: {
            label: 'TMDB read access token',
            description:
                'Optional TMDB API read access token (v4 Bearer token). The token is encrypted with your operating system credential storage. Titles and movie years are sent to TMDB when fetching metadata.',
            placeholder: 'Paste API read access token',
        },
    };

    constructor(private readonly fetcher: typeof fetch = fetch) {}

    posterFilename(url: string) {
        return /^https:\/\/image\.tmdb\.org\/t\/p\/w342\/([\w.-]+\.(?:jpg|png|webp))$/i.exec(
            url
        )?.[1];
    }

    async search(item: MetadataSearchItem, token: string, signal: AbortSignal) {
        await delay(250, undefined, { signal });

        const response = await this.fetcher(tmdbSearchUrl(item), {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
            },
            signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });

        signal.throwIfAborted();

        if (!response.ok) {
            throw new MetadataRequestError(
                response.status,
                [401, 403, 429].includes(response.status)
            );
        }

        const metadata = selectMetadata(item, await response.json());

        signal.throwIfAborted();

        return metadata;
    }
}
