import { realpath, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { shell } from 'electron';
import { z } from 'zod';
import type {
    LibrarySnapshot,
    MediaItem,
    Metadata,
} from '../../shared/library';
import type { SettingsService } from './settings.service';
import { isVideo, isWithin, scanMedia, type Playable } from './media-scanner';
import { log } from '../infrastructure/logger';
import {
    MetadataRequestError,
    type MetadataProvider,
} from './metadata/metadata-provider';
import type { MetadataStore } from './metadata/metadata-store';
import type { PosterCache } from './poster-cache';

const metadataSchema = z.object({
    poster: z.string().optional(),
    overview: z.string().optional(),
    year: z.string().optional(),
});

const key = (item: MediaItem) =>
    JSON.stringify(['v2', item.kind, item.name.toLowerCase(), item.year]);

export class LibraryService {
    private snapshot: LibrarySnapshot = {
        items: [],
        scanning: false,
        warnings: [],
        metadataStatus: '',
    };

    private files = new Map<string, Playable>();

    private controller?: AbortController;

    constructor(
        private readonly settings: SettingsService,
        private readonly provider: MetadataProvider,
        private readonly metadataStore: MetadataStore,
        private readonly posters: PosterCache,
        private readonly publish: (snapshot: LibrarySnapshot) => void
    ) {}

    get() {
        return this.snapshot;
    }

    getProviderInfo() {
        return this.provider.info;
    }

    hasToken() {
        return this.metadataStore.hasToken();
    }

    async setToken(token: string) {
        if (!this.provider.info.credential) {
            throw new Error(
                'The active metadata provider does not use a token.'
            );
        }

        await this.metadataStore.setToken(token);
        log.info(
            token ? 'Metadata credential saved' : 'Metadata credential removed',
            {
                provider: this.provider.info.id,
            }
        );
        void this.refresh();

        return this.hasToken();
    }

    private update(patch: Partial<LibrarySnapshot>) {
        this.snapshot = { ...this.snapshot, ...patch };
        this.publish(this.snapshot);
    }

    async refresh(force = false) {
        this.controller?.abort();

        const controller = new AbortController();

        this.controller = controller;

        const { signal } = controller;

        this.files.clear();
        this.update({
            items: [],
            scanning: true,
            warnings: [],
            metadataStatus: '',
        });

        const startedAt = Date.now();

        try {
            const settings = this.settings.get();

            log.info('Media scan started', {
                moviesConfigured: Boolean(settings.moviesDirectory),
                tvConfigured: Boolean(settings.tvShowsDirectory),
                forceMetadata: force,
            });

            const scanned = await scanMedia(settings, signal);

            signal.throwIfAborted();
            this.files = scanned.files;

            const movies = scanned.items.filter(
                (item) => item.kind === 'movie'
            ).length;

            const shows = scanned.items.filter((item) => item.kind === 'tv');

            log.info('Media scan completed', {
                movies,
                tvShows: shows.length,
                episodes: shows.reduce(
                    (count, show) => count + show.episodes.length,
                    0
                ),
                playableFiles: scanned.files.size,
                elapsedMs: Date.now() - startedAt,
            });

            for (const warning of scanned.warnings) {
                log.warn('Media scan warning:', warning);
            }

            const cached = this.metadataStore.getEntries();

            const entries: Record<string, Metadata> = {};

            for (const item of scanned.items) {
                const result = metadataSchema.safeParse(cached[key(item)]);

                if (result.success) {
                    entries[key(item)] = result.data;
                }
            }

            const provider = this.provider.info.id;

            const localPosters = new Map<string, string>();
            const failedPosters = new Set<string>();

            const display = () =>
                scanned.items.map((item) => {
                    const metadata = entries[key(item)];

                    return {
                        ...item,
                        ...metadata,
                        poster:
                            metadata?.poster &&
                            localPosters.get(metadata.poster),
                    };
                });

            const cachedUrls = [
                ...new Set(
                    Object.values(entries).flatMap(
                        (entry) => entry.poster ?? []
                    )
                ),
            ];

            const missingUrls: string[] = [];

            for (const url of cachedUrls) {
                signal.throwIfAborted();

                const local = await this.posters.get(url);

                if (local) {
                    localPosters.set(url, local);
                } else {
                    missingUrls.push(url);
                }
            }

            signal.throwIfAborted();
            this.update({
                items: display(),
                warnings: scanned.warnings,
                scanning: false,
            });

            const downloadPoster = async (url: string) => {
                if (localPosters.has(url) || failedPosters.has(url)) {
                    return;
                }

                try {
                    const local = await this.posters.download(url, signal);

                    signal.throwIfAborted();
                    localPosters.set(url, local);
                } catch (error) {
                    signal.throwIfAborted();
                    failedPosters.add(url);
                    log.warn('Metadata poster download failed', {
                        provider,
                        poster: this.provider.posterFilename(url),
                        reason:
                            error instanceof Error
                                ? error.name
                                : 'Unknown error',
                    });
                }
            };

            // Existing cached metadata contains public poster URLs. Download missing images
            // without re-querying the provider or requiring an API token.
            for (const [index, url] of missingUrls.entries()) {
                signal.throwIfAborted();
                this.update({
                    metadataStatus: `Downloading posters (${index + 1}/${missingUrls.length})…`,
                });
                await downloadPoster(url);
                signal.throwIfAborted();
                this.update({ items: display() });
            }

            const posterStatus = () =>
                failedPosters.size
                    ? ` ${failedPosters.size} poster downloads failed; rescan to retry.`
                    : '';

            const credential = this.provider.info.credential;

            if (credential && !this.hasToken()) {
                log.info('Metadata skipped: no credential configured', {
                    provider: this.provider.info.id,
                });
                this.update({
                    metadataStatus:
                        `Add the ${credential.label} in Settings to download posters and descriptions.` +
                        posterStatus(),
                });

                return;
            }

            let token = '';

            try {
                if (credential) {
                    token = await this.metadataStore.getToken(signal);
                }
            } catch {
                if (signal.aborted) {
                    return;
                }

                log.warn('Unable to decrypt saved metadata credential');
                this.update({
                    metadataStatus: `Unable to access saved ${this.provider.info.name} credentials. Re-enter the token in Settings.`,
                });

                return;
            }

            const missing = scanned.items.filter(
                (item) => force || !entries[key(item)]?.poster
            );

            if (!missing.length) {
                log.info('Metadata up to date', {
                    cachedTitles: scanned.items.length,
                });
                this.update({
                    metadataStatus: 'Metadata up to date.' + posterStatus(),
                });

                return;
            }

            const metadataStartedAt = Date.now();

            log.info('Metadata refresh started', {
                requested: missing.length,
                force,
            });

            let completed = 0;

            let failed = 0;

            let missingPosters = 0;

            for (const item of missing) {
                signal.throwIfAborted();
                this.update({
                    metadataStatus: `Downloading metadata (${completed}/${missing.length})…`,
                });

                const title = {
                    provider,
                    kind: item.kind,
                    title: item.name,
                    year: item.year,
                };

                const requestStartedAt = Date.now();

                log.info('Metadata searching for title', title);

                try {
                    const metadata = await this.provider.search(
                        item,
                        token,
                        signal
                    );

                    signal.throwIfAborted();

                    entries[key(item)] = metadata ?? {};
                    this.metadataStore.saveEntries({ ...cached, ...entries });

                    if (metadata) {
                        log.info('Metadata retrieved', {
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
                        await downloadPoster(metadata.poster);
                        signal.throwIfAborted();
                    } else {
                        missingPosters++;
                        log.warn('Metadata poster not found', title);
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
                            completed,
                            requested: missing.length,
                        });
                        this.update({
                            metadataStatus: `${this.provider.info.name} returned HTTP ${error.status}. Check your token or try again later.`,
                        });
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
                            error instanceof Error
                                ? error.name
                                : 'Unknown error',
                        elapsedMs: Date.now() - requestStartedAt,
                    });
                }

                completed++;
                this.update({ items: display() });
            }

            if (!signal.aborted) {
                log.info('Metadata refresh completed', {
                    requested: missing.length,
                    completed,
                    postersFound: completed - missingPosters - failed,
                    missingPosters,
                    posterDownloadFailures: failedPosters.size,
                    failed,
                    elapsedMs: Date.now() - metadataStartedAt,
                });

                const details = [
                    missingPosters > 0
                        ? `${missingPosters} titles without matching posters`
                        : '',
                    failed > 0 ? `${failed} failed requests` : '',
                ].filter(Boolean);

                this.update({
                    metadataStatus: `Metadata refresh complete.${details.length ? ' ' + details.join('; ') + '.' : ''}${posterStatus()}`,
                });
            }
        } catch (error) {
            if (signal.aborted) {
                return;
            }

            log.error('Library scan or metadata retrieval failed', {
                reason: error instanceof Error ? error.name : 'Unknown error',
            });

            this.update({
                scanning: false,
                metadataStatus:
                    'Unable to refresh library or metadata. Try again.',
            });
        } finally {
            if (signal.aborted) {
                log.info('Library refresh cancelled');
            }

            if (this.controller === controller) {
                this.controller = undefined;
            }
        }
    }

    async play(id: string) {
        const file = this.files.get(id);

        let stage = 'lookup';

        try {
            if (!file) {
                throw new Error(
                    'File is no longer in the library. Rescan and try again.'
                );
            }

            stage = 'validate file';

            const actual = await realpath(file.path);

            if (
                !isWithin(file.root, actual) ||
                !isVideo(actual) ||
                !(await stat(actual)).isFile()
            ) {
                throw new Error('Media file is unavailable.');
            }

            stage = 'open default player';

            const error = await shell.openPath(actual);

            if (error) {
                throw new Error('Unable to open media in the default player.');
            }

            log.info('Media opened in default player', {
                filename: basename(file.path),
            });
        } catch (error) {
            log.warn('Media playback failed', {
                filename: file && basename(file.path),
                stage,
                reason: error instanceof Error ? error.name : 'Unknown error',
            });

            throw error;
        }
    }
}
