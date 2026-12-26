import { z } from 'zod';
import type { MediaItem, Metadata } from '../../../shared/library';
import { log } from '../../infrastructure/logger';
import type { PosterCache } from '../poster-cache';
import {
    MetadataRequestError,
    type MetadataProvider,
} from './metadata-provider';
import type { MetadataStore } from './metadata-store';

const metadataSchema = z.object({
    poster: z.string().optional(),
    overview: z.string().optional(),
    year: z.string().optional(),
});

const batchSize = 25;
const publishIntervalMs = 1000;

function cacheKey(item: MediaItem) {
    return JSON.stringify([
        'v2',
        item.kind,
        item.name.toLowerCase(),
        item.year,
    ]);
}

function metadataChanged(previous: Metadata | undefined, next: Metadata) {
    return (
        previous?.poster !== next.poster ||
        previous?.overview !== next.overview ||
        previous?.year !== next.year
    );
}

// Each refresh has independent working data so a cancelled refresh cannot replace newer results.
interface RefreshState {
    items: MediaItem[];
    entries: Record<string, Metadata>;
    localPosters: Map<string, string>;
    failedPosters: Set<string>;
    changes: number;
    lastPublishedAt: number;
}

interface RefreshOptions {
    force: boolean;
    signal: AbortSignal;
    onItems: (items: MediaItem[]) => void;
    onStatus: (status: string) => void;
}

function displayItems(state: RefreshState): MediaItem[] {
    return state.items.map((item) => {
        const metadata = state.entries[cacheKey(item)];

        return {
            ...item,
            ...metadata,
            poster: metadata?.poster && state.localPosters.get(metadata.poster),
        };
    });
}

function titlesToSearch(state: RefreshState, force: boolean) {
    const missing = new Map<string, MediaItem>();

    for (const item of state.items) {
        const key = cacheKey(item);

        // An empty entry is a completed search with no match, not a missing search.
        if (force || !Object.hasOwn(state.entries, key)) {
            missing.set(key, item);
        }
    }

    return [...missing.values()];
}

function posterStatus(state: RefreshState) {
    return state.failedPosters.size
        ? ` ${state.failedPosters.size} poster downloads failed; rescan to retry.`
        : '';
}

function publishChanges(
    state: RefreshState,
    options: RefreshOptions,
    flush = false
) {
    if (state.changes === 0) {
        return;
    }

    if (
        !flush &&
        state.changes < batchSize &&
        Date.now() - state.lastPublishedAt < publishIntervalMs
    ) {
        return;
    }

    options.signal.throwIfAborted();
    options.onItems(displayItems(state));
    state.changes = 0;
    state.lastPublishedAt = Date.now();
}

export class MetadataService {
    private pendingEntries: Record<string, Metadata> = {};

    constructor(
        private readonly provider: MetadataProvider,
        private readonly store: Pick<
            MetadataStore,
            'getEntries' | 'saveEntries' | 'hasToken' | 'setToken' | 'getToken'
        >,
        private readonly posters: Pick<PosterCache, 'get' | 'download'>
    ) {}

    hasToken() {
        return this.store.hasToken();
    }

    async setToken(token: string) {
        await this.store.setToken(token);
        log.info(
            token ? 'Metadata credential saved' : 'Metadata credential removed',
            {
                provider: this.provider.info.id,
            }
        );
    }

    flush() {
        if (Object.keys(this.pendingEntries).length === 0) {
            return;
        }

        try {
            this.store.saveEntries({
                ...this.store.getEntries(),
                ...this.pendingEntries,
            });
            this.pendingEntries = {};
        } catch (error) {
            log.warn('Unable to save metadata cache', {
                reason: error instanceof Error ? error.name : 'Unknown error',
            });
        }
    }

    async refresh(items: MediaItem[], options: RefreshOptions) {
        const { signal, force, onItems, onStatus } = options;
        const state: RefreshState = {
            items,
            entries: this.loadEntries(items),
            localPosters: new Map(),
            failedPosters: new Set(),
            changes: 0,
            lastPublishedAt: Date.now(),
        };

        const missingPosters = await this.findMissingPosters(state, signal);

        signal.throwIfAborted();
        onItems(displayItems(state));
        state.lastPublishedAt = Date.now();

        // Missing images can be retried without searching TMDB or requiring a token.
        for (const [index, url] of missingPosters.entries()) {
            signal.throwIfAborted();
            onStatus(
                `Downloading posters (${index + 1}/${missingPosters.length})…`
            );
            await this.downloadPoster(state, url, signal);
            signal.throwIfAborted();
            publishChanges(state, options);
        }

        publishChanges(state, options, true);

        if (!this.hasToken()) {
            log.debug('Metadata skipped: no credential configured', {
                provider: this.provider.info.id,
            });
            onStatus(
                `Add the ${this.provider.info.name} read access token in Settings to download posters and descriptions.` +
                    posterStatus(state)
            );
            return;
        }

        let token: string;

        try {
            token = await this.store.getToken(signal);
        } catch {
            if (!signal.aborted) {
                log.warn('Unable to decrypt saved metadata credential');
                onStatus(
                    `Unable to access saved ${this.provider.info.name} credentials. Re-enter the token in Settings.`
                );
            }
            return;
        }

        signal.throwIfAborted();
        const missing = titlesToSearch(state, force);

        if (!missing.length) {
            log.debug('Metadata up to date', { cachedTitles: items.length });
            onStatus('Metadata up to date.' + posterStatus(state));
            return;
        }

        await this.searchTitles(state, missing, token, options);
    }

    private loadEntries(items: MediaItem[]) {
        const cached = { ...this.store.getEntries(), ...this.pendingEntries };
        const entries: Record<string, Metadata> = {};

        for (const item of items) {
            const key = cacheKey(item);
            const result = metadataSchema.safeParse(cached[key]);

            if (result.success) {
                entries[key] = result.data;
            }
        }

        return entries;
    }

    private async findMissingPosters(state: RefreshState, signal: AbortSignal) {
        const urls = new Set<string>();

        for (const entry of Object.values(state.entries)) {
            if (entry.poster) {
                urls.add(entry.poster);
            }
        }

        const missing: string[] = [];

        for (const url of urls) {
            signal.throwIfAborted();
            const local = await this.posters.get(url);

            if (local) {
                state.localPosters.set(url, local);
            } else {
                missing.push(url);
            }
        }

        return missing;
    }

    private async downloadPoster(
        state: RefreshState,
        url: string,
        signal: AbortSignal
    ) {
        if (state.localPosters.has(url) || state.failedPosters.has(url)) {
            return;
        }

        try {
            const local = await this.posters.download(url, signal);
            signal.throwIfAborted();
            state.localPosters.set(url, local);
            state.changes++;
        } catch (error) {
            signal.throwIfAborted();
            state.failedPosters.add(url);
            log.warn('Metadata poster download failed', {
                provider: this.provider.info.id,
                poster: this.provider.posterFilename(url),
                reason: error instanceof Error ? error.name : 'Unknown error',
            });
        }
    }

    private saveEntry(
        state: RefreshState,
        item: MediaItem,
        metadata: Metadata | undefined
    ) {
        const key = cacheKey(item);
        const next = metadata ?? {};

        if (metadataChanged(state.entries[key], next)) {
            state.changes++;
        }

        state.entries[key] = next;
        this.pendingEntries[key] = next;
    }

    private async searchTitles(
        state: RefreshState,
        titles: MediaItem[],
        token: string,
        options: RefreshOptions
    ) {
        const { signal, onStatus, force } = options;
        const startedAt = Date.now();
        let failed = 0;
        let missingPosters = 0;
        let savedSinceFlush = 0;

        log.info('Metadata refresh started', {
            requested: titles.length,
            force,
        });

        for (const [index, item] of titles.entries()) {
            signal.throwIfAborted();
            onStatus(`Downloading metadata (${index}/${titles.length})…`);

            const title = {
                provider: this.provider.info.id,
                kind: item.kind,
                title: item.name,
                year: item.year,
            };
            const requestStartedAt = Date.now();
            log.debug('Metadata searching for title', title);

            try {
                const metadata = await this.provider.search(
                    item,
                    token,
                    signal
                );
                signal.throwIfAborted();
                this.saveEntry(state, item, metadata);
                savedSinceFlush++;

                if (savedSinceFlush >= batchSize) {
                    this.flush();
                    savedSinceFlush = 0;
                }

                if (metadata) {
                    log.debug('Metadata retrieved', {
                        ...title,
                        matchedYear: metadata.year,
                        poster:
                            metadata.poster &&
                            this.provider.posterFilename(metadata.poster),
                        hasOverview: Boolean(metadata.overview),
                        elapsedMs: Date.now() - requestStartedAt,
                    });
                }

                if (metadata?.poster) {
                    await this.downloadPoster(state, metadata.poster, signal);
                    signal.throwIfAborted();
                } else {
                    missingPosters++;
                    log.debug('Metadata poster not found', title);
                }
            } catch (error) {
                signal.throwIfAborted();

                if (
                    error instanceof MetadataRequestError &&
                    error.stopRefresh
                ) {
                    log.warn('Metadata refresh stopped', {
                        ...title,
                        httpStatus: error.status,
                        completed: index,
                        requested: titles.length,
                    });
                    publishChanges(state, options, true);
                    onStatus(
                        `${this.provider.info.name} returned HTTP ${error.status}. Check your token or try again later.`
                    );
                    return;
                }

                failed++;
                log.warn('Metadata request failed', {
                    ...title,
                    httpStatus:
                        error instanceof MetadataRequestError
                            ? error.status
                            : undefined,
                    reason:
                        error instanceof Error ? error.name : 'Unknown error',
                    elapsedMs: Date.now() - requestStartedAt,
                });
            }

            publishChanges(state, options);
        }

        signal.throwIfAborted();
        publishChanges(state, options, true);
        log.info('Metadata refresh completed', {
            requested: titles.length,
            completed: titles.length,
            postersFound: titles.length - missingPosters - failed,
            missingPosters,
            posterDownloadFailures: state.failedPosters.size,
            failed,
            elapsedMs: Date.now() - startedAt,
        });

        const details: string[] = [];

        if (missingPosters > 0) {
            details.push(`${missingPosters} titles without matching posters`);
        }

        if (failed > 0) {
            details.push(`${failed} failed requests`);
        }

        const summary = details.length ? ' ' + details.join('; ') + '.' : '';
        onStatus(`Metadata refresh complete.${summary}${posterStatus(state)}`);
    }
}
