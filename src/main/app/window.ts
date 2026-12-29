import { join } from 'node:path';
import { BrowserWindow, app, session } from 'electron';
import { WindowStateStore } from '../infrastructure/window-state';
import { log } from '../infrastructure/logger';

export function createWindow(rendererFile: string, devUrl?: string) {
    const store = new WindowStateStore();

    const { maximized, ...bounds } = store.load();

    const window = new BrowserWindow({
        ...bounds,
        minWidth: 640,
        minHeight: 480,
        show: false,
        autoHideMenuBar: process.platform !== 'darwin',
        icon: join(app.getAppPath(), 'resources/icon.png'),
        webPreferences: {
            preload: join(import.meta.dirname, '../preload/index.cjs'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            devTools: !app.isPackaged,
        },
    });

    session.defaultSession.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false)
    );

    session.defaultSession.setPermissionCheckHandler(() => false);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.on('will-redirect', (event) => event.preventDefault());
    window.webContents.on('render-process-gone', (_event, details) =>
        log.error('Renderer terminated', details.reason)
    );

    window.once('ready-to-show', () => {
        if (maximized) {
            window.maximize();
        }

        window.show();
    });

    window.on('close', () => {
        try {
            store.save(window);
        } catch (error) {
            log.error('Window state save failed', error);
        }
    });

    if (devUrl) {
        void window.loadURL(devUrl);
    } else {
        void window.loadFile(rendererFile);
    }

    return window;
}
