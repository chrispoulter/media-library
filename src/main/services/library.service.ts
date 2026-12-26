import { realpath, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { shell } from 'electron';
import type {
    LibrarySnapshot,
    LibraryChange,
    RefreshMode,
} from '../../shared/library';
import type { SettingsService } from './settings.service';
import { isVideo, isWithin, scanMedia, type Playable } from './media-scanner';
import { log } from '../infrastructure/logger';
import type { MetadataService } from './metadata/metadata.service';

export class LibraryService {
    private snapshot: LibrarySnapshot = {
        revision: 0,
        items: [],
        scanning: false,
        warnings: [],
        metadataStatus: '',
    };

    private files = new Map<string, Playable>();

    private controller?: AbortController;

    constructor(
        private readonly settings: Pick<SettingsService, 'get'>,
        private readonly metadata: MetadataService,
        private readonly publish: (change: LibraryChange) => void
    ) {}

    get() {
        return this.snapshot;
    }

    hasToken() {
        return this.metadata.hasToken();
    }

    async setToken(token: string) {
        await this.metadata.setToken(token);
        void this.refresh();

        return this.hasToken();
    }

    private update(patch: Partial<LibrarySnapshot>) {
        const revision = this.snapshot.revision + 1;
        this.snapshot = { ...this.snapshot, ...patch, revision };
        this.publish({ ...patch, revision });
    }

    async refresh(mode: RefreshMode = 'scan') {
        this.controller?.abort();
        this.metadata.flush();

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
                mode,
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

            await this.metadata.refresh(scanned.items, {
                mode,
                signal,
                onItems: (items) => {
                    if (this.snapshot.scanning) {
                        this.update({
                            items,
                            warnings: scanned.warnings,
                            scanning: false,
                        });
                    } else {
                        this.update({ items });
                    }
                },
                onStatus: (metadataStatus) => this.update({ metadataStatus }),
            });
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
                log.debug('Library refresh cancelled');
            }

            if (this.controller === controller) {
                this.metadata.flush();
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
