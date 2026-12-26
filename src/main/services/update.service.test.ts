import { beforeEach, describe, expect, it, vi } from 'vitest';
import updater from 'electron-updater';
import { UpdateService } from './update.service';

const mocks = vi.hoisted(() => ({
    app: { isPackaged: true },
    showMessageBox: vi.fn(),
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    quitAndInstall: vi.fn(),
    logError: vi.fn(),
}));

vi.mock('electron', () => ({
    app: mocks.app,
    BrowserWindow: {
        getFocusedWindow: () => null,
        getAllWindows: () => [],
    },
    dialog: { showMessageBox: mocks.showMessageBox },
}));

vi.mock('electron-updater', () => ({
    default: {
        autoUpdater: {
            checkForUpdates: mocks.checkForUpdates,
            downloadUpdate: mocks.downloadUpdate,
            quitAndInstall: mocks.quitAndInstall,
        },
    },
}));

vi.mock('../infrastructure/logger', () => ({
    log: { error: mocks.logError, warn: vi.fn() },
}));

const available = { isUpdateAvailable: true, updateInfo: { version: '2.0.0' } };

beforeEach(() => {
    vi.resetAllMocks();
    mocks.app.isPackaged = true;
    mocks.checkForUpdates.mockResolvedValue(available);
    mocks.showMessageBox.mockResolvedValue({ response: 1 });
    mocks.downloadUpdate.mockResolvedValue([]);
});

describe('application updates', () => {
    it('does not contact the update feed during development', async () => {
        mocks.app.isPackaged = false;
        const updates = new UpdateService();

        await updates.check();
        await updates.check(true);

        expect(mocks.checkForUpdates).not.toHaveBeenCalled();
        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Updates are disabled in development.',
            })
        );
    });

    it('only shows the up-to-date message for a manual check', async () => {
        mocks.checkForUpdates.mockResolvedValue({ isUpdateAvailable: false });
        const updates = new UpdateService();

        await updates.check();
        expect(mocks.showMessageBox).not.toHaveBeenCalled();

        await updates.check(true);
        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ message: 'You are up to date.' })
        );
    });

    it('reports when updates are unavailable for this installation', async () => {
        mocks.checkForUpdates.mockResolvedValue(null);
        await new UpdateService().check(true);

        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Updates are unavailable for this installation.',
            })
        );
    });

    it('asks before downloading and does not download when the user declines', async () => {
        await new UpdateService().check();

        expect(updater.autoUpdater.autoDownload).toBe(false);
        expect(updater.autoUpdater.autoInstallOnAppQuit).toBe(false);

        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Version 2.0.0 is available.',
                buttons: ['Download', 'Later'],
                defaultId: 1,
                cancelId: 1,
            })
        );
        expect(mocks.downloadUpdate).not.toHaveBeenCalled();
        expect(mocks.quitAndInstall).not.toHaveBeenCalled();
    });

    it('offers to restart only after the download is complete', async () => {
        let finishDownload!: () => void;
        let downloadStarted!: () => void;
        const started = new Promise<void>((resolve) => {
            downloadStarted = resolve;
        });
        mocks.downloadUpdate.mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    finishDownload = resolve;
                    downloadStarted();
                })
        );
        mocks.showMessageBox.mockResolvedValue({ response: 0 });

        const check = new UpdateService().check();
        await started;
        expect(mocks.showMessageBox).toHaveBeenCalledTimes(1);
        expect(mocks.quitAndInstall).not.toHaveBeenCalled();

        finishDownload();
        await check;
        expect(mocks.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({
                buttons: ['Restart and install', 'Later'],
            })
        );
        expect(mocks.quitAndInstall).toHaveBeenCalledOnce();
    });

    it('offers a downloaded update again on manual check without downloading twice', async () => {
        mocks.showMessageBox.mockResolvedValueOnce({ response: 0 });
        const updates = new UpdateService();

        await updates.check();
        expect(mocks.quitAndInstall).not.toHaveBeenCalled();

        mocks.showMessageBox.mockResolvedValueOnce({ response: 0 });
        await updates.check(true);

        expect(mocks.checkForUpdates).toHaveBeenCalledOnce();
        expect(mocks.downloadUpdate).toHaveBeenCalledOnce();
        expect(mocks.quitAndInstall).toHaveBeenCalledOnce();
    });

    it('does not start another check while an update is being checked or downloaded', async () => {
        let finishCheck!: (result: typeof available) => void;
        mocks.checkForUpdates.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finishCheck = resolve;
                })
        );
        const updates = new UpdateService();
        const first = updates.check();

        await updates.check(true);
        expect(mocks.checkForUpdates).toHaveBeenCalledOnce();
        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'An update check or download is already in progress.',
            })
        );

        finishCheck(available);
        await first;
    });

    it('logs a failed automatic check and shows errors for manual checks, allowing retry', async () => {
        mocks.checkForUpdates
            .mockRejectedValueOnce(new Error('Offline'))
            .mockRejectedValueOnce(new Error('Still offline'));
        const updates = new UpdateService();

        await updates.check();
        expect(mocks.logError).toHaveBeenCalledOnce();
        expect(mocks.showMessageBox).not.toHaveBeenCalled();

        await updates.check(true);
        expect(mocks.showMessageBox).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ type: 'error' })
        );

        await updates.check(true);
        expect(mocks.checkForUpdates).toHaveBeenCalledTimes(3);
        expect(mocks.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({ message: 'Version 2.0.0 is available.' })
        );
    });

    it('shows an error when a user-approved background download fails', async () => {
        mocks.showMessageBox.mockResolvedValueOnce({ response: 0 });
        mocks.downloadUpdate.mockRejectedValueOnce(
            new Error('Download failed')
        );

        await new UpdateService().check();

        expect(mocks.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({ type: 'error' })
        );
        expect(mocks.quitAndInstall).not.toHaveBeenCalled();
    });
});
