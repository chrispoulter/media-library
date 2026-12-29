import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import log from 'electron-log/main';
import { app, shell } from 'electron';
import { z } from 'zod';

const logLevel = z.enum(['error', 'warn', 'info', 'debug']).catch('info');

export function initLogger() {
    log.transports.file.resolvePathFn = () =>
        join(app.getPath('logs'), 'main.log');
    log.transports.file.maxSize = 5 * 1024 * 1024;
    log.transports.file.level = logLevel.parse(
        process.env.MEDIA_LIBRARY_LOG_LEVEL
    );
    log.transports.console.level = 'debug';
    log.errorHandler.startCatching({ showDialog: false });
    log.info('Application started', {
        version: app.getVersion(),
        electron: process.versions.electron,
        platform: process.platform,
        arch: process.arch,
        packaged: app.isPackaged,
    });
}

export async function openLogs() {
    const folder = app.getPath('logs');

    await mkdir(folder, { recursive: true });

    const error = await shell.openPath(folder);

    if (error) {
        throw new Error(error);
    }
}

export { log };
