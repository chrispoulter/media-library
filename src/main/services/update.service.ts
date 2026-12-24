import { app, BrowserWindow } from 'electron';
import updater from 'electron-updater';
import { channels, type UpdateState } from '../../shared/contracts';
import { log } from '../infrastructure/logger';

const { autoUpdater } = updater;

export class UpdateService {
    private state: UpdateState = {
        status: app.isPackaged ? 'idle' : 'disabled',
    };

    constructor() {
        if (!app.isPackaged) {
            return;
        }

        autoUpdater.logger = log;
        autoUpdater.autoDownload = false;
        autoUpdater.autoInstallOnAppQuit = false;
        autoUpdater.on('checking-for-update', () =>
            this.set({ status: 'checking' })
        );
        autoUpdater.on('update-available', (info) =>
            this.set({ status: 'available', version: info.version })
        );
        autoUpdater.on('update-not-available', () =>
            this.set({ status: 'current' })
        );
        autoUpdater.on('download-progress', (info) =>
            this.set({
                ...this.state,
                status: 'downloading',
                progress: info.percent,
            })
        );
        autoUpdater.on('update-downloaded', (info) =>
            this.set({ status: 'ready', version: info.version })
        );
        autoUpdater.on('error', (error) => this.fail(error));
    }

    get(): UpdateState {
        return this.state;
    }

    async check() {
        if (
            !app.isPackaged ||
            ['checking', 'downloading', 'ready'].includes(this.state.status)
        ) {
            return;
        }

        this.set({ status: 'checking' });

        try {
            await autoUpdater.checkForUpdates();
        } catch (error) {
            this.fail(error);
        }
    }

    async download() {
        if (this.state.status !== 'available') {
            return;
        }

        this.set({ ...this.state, status: 'downloading', progress: 0 });

        try {
            await autoUpdater.downloadUpdate();
        } catch (error) {
            this.fail(error);
        }
    }

    install() {
        if (this.state.status === 'ready') {
            autoUpdater.quitAndInstall();
        }
    }

    private fail(error: unknown) {
        log.error('Update operation failed', error);
        this.set({
            status: 'error',
            message: 'Unable to complete the update. Please try again later.',
        });
    }

    private set(state: UpdateState) {
        this.state = state;

        for (const window of BrowserWindow.getAllWindows()) {
            if (!window.isDestroyed()) {
                window.webContents.send(channels.updatesChanged, state);
            }
        }
    }
}
