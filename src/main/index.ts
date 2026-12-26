import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { app, BrowserWindow, protocol } from 'electron';
import { appConfig } from '../shared/app-config';
import { initLogger, log } from './infrastructure/logger';
import { SettingsService } from './services/settings.service';
import { UpdateService } from './services/update.service';
import { createWindow } from './app/window';
import { LibraryService } from './services/library.service';
import { channels } from '../shared/contracts';
import { registerHandlers } from './ipc';
import { PosterCache, posterScheme } from './services/poster-cache';
import { TmdbMetadataProvider } from './services/metadata/tmdb-metadata-provider';
import { MetadataStore } from './services/metadata/metadata-store';
import { MetadataService } from './services/metadata/metadata.service';

protocol.registerSchemesAsPrivileged([
    { scheme: posterScheme, privileges: { standard: true, secure: true } },
]);

app.setName(appConfig.name);

const testData = !app.isPackaged
    ? process.env.MEDIA_LIBRARY_TEST_USER_DATA
    : undefined;

if (!app.isPackaged) {
    const devData =
        testData ?? join(app.getPath('appData'), appConfig.dataName + '-dev');

    mkdirSync(devData, { recursive: true });
    app.setPath('userData', devData);
    app.setPath('logs', join(app.getPath('userData'), 'logs'));
}

const lock = app.requestSingleInstanceLock();

if (!lock) {
    app.quit();
} else {
    let window: BrowserWindow | undefined;

    const rendererFile = join(import.meta.dirname, '../renderer/index.html');

    const devUrl = !app.isPackaged
        ? process.env.ELECTRON_RENDERER_URL
        : undefined;

    app.on('second-instance', () => {
        if (!window) {
            return;
        }

        if (window.isMinimized()) {
            window.restore();
        }

        window.focus();
    });

    app.whenReady()
        .then(() => {
            initLogger();
            if (process.platform === 'win32') {
                app.setAppUserModelId(
                    app.isPackaged ? appConfig.id : process.execPath
                );
            }

            const settings = new SettingsService();
            const updates = new UpdateService();
            const provider = new TmdbMetadataProvider();
            const userData = app.getPath('userData');
            const metadataStore = new MetadataStore(userData, provider.info.id);
            const posters = new PosterCache(
                join(userData, 'posters'),
                provider
            );

            const metadata = new MetadataService(
                provider,
                metadataStore,
                posters
            );

            protocol.handle(posterScheme, (request) =>
                request.method === 'GET'
                    ? posters.serve(request.url)
                    : new Response(null, { status: 405 })
            );

            const library = new LibraryService(
                settings,
                metadata,
                (snapshot) => {
                    if (window && !window.isDestroyed()) {
                        window.webContents.send(
                            channels.libraryChanged,
                            snapshot
                        );
                    }
                }
            );

            registerHandlers({
                settings,
                library,
                updates,
                getContents: () => window?.webContents,
                rendererFile,
                devUrl,
            });

            const open = () => {
                window = createWindow(rendererFile, devUrl);
                window.on('closed', () => {
                    window = undefined;
                });
            };

            open();
            void library.refresh();

            if (app.isPackaged) {
                setTimeout(() => void updates.check(), 5000);
            }

            app.on('activate', () => {
                if (!window) {
                    open();
                }
            });

            app.on('before-quit', () => {
                metadata.flush();
                log.info('Application shutting down');
            });
        })
        .catch((error: unknown) => {
            log.error('Startup failed', error);
            app.exit(1);
        });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
}
