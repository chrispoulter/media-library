import { app, BrowserWindow, dialog, type MessageBoxOptions } from 'electron';
import updater from 'electron-updater';
import { log } from '../infrastructure/logger';

const { autoUpdater } = updater;

function showMessage(options: MessageBoxOptions) {
    const window =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];

    if (window && !window.isDestroyed()) {
        return dialog.showMessageBox(window, options);
    }

    return dialog.showMessageBox(options);
}

export class UpdateService {
    private busy = false;
    private downloaded = false;

    constructor() {
        if (app.isPackaged) {
            autoUpdater.logger = log;
            autoUpdater.autoDownload = false;
            autoUpdater.autoInstallOnAppQuit = false;
        }
    }

    async check(manual = false) {
        if (!app.isPackaged) {
            if (manual) {
                await showMessage({
                    type: 'info',
                    message: 'Updates are disabled in development.',
                });
            }
            return;
        }

        if (this.busy) {
            if (manual) {
                await showMessage({
                    type: 'info',
                    message:
                        'An update check or download is already in progress.',
                });
            }
            return;
        }

        this.busy = true;
        let notifyOnError = manual;

        try {
            if (!this.downloaded) {
                const result = await autoUpdater.checkForUpdates();

                if (!result?.isUpdateAvailable) {
                    if (manual) {
                        await showMessage({
                            type: 'info',
                            message: result
                                ? 'You are up to date.'
                                : 'Updates are unavailable for this installation.',
                        });
                    }
                    return;
                }

                const { response } = await showMessage({
                    type: 'info',
                    title: 'Update available',
                    message: `Version ${result.updateInfo.version} is available.`,
                    detail: 'Download the update in the background? You can continue using the application.',
                    buttons: ['Download', 'Later'],
                    defaultId: 1,
                    cancelId: 1,
                });

                if (response !== 0) {
                    return;
                }

                notifyOnError = true;
                await autoUpdater.downloadUpdate();
                this.downloaded = true;
            }

            const { response } = await showMessage({
                type: 'info',
                title: 'Update ready',
                message: 'The update has been downloaded.',
                detail: 'Restart and install now? You can also return to Settings and check for updates later to install it.',
                buttons: ['Restart and install', 'Later'],
                defaultId: 1,
                cancelId: 1,
            });

            if (response === 0) {
                autoUpdater.quitAndInstall();
            }
        } catch (error) {
            log.error('Update operation failed', error);

            if (notifyOnError) {
                await showMessage({
                    type: 'error',
                    message: 'Unable to complete the update.',
                    detail: 'Please try again later.',
                }).catch((dialogError: unknown) =>
                    log.warn('Unable to show update error', dialogError)
                );
            }
        } finally {
            this.busy = false;
        }
    }
}
