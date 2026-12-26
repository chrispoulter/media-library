import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type { IpcMainInvokeEvent, WebContents } from 'electron';

function rendererPath(file: string) {
    // fileURLToPath may change the drive letter's case on Windows.
    // Preserve the rest of the path (including case-sensitive directory names).
    return resolve(file).replace(/^[a-z]:/i, (drive) => drive.toUpperCase());
}

export function isTrustedUrl(
    url: string,
    rendererFile: string,
    devUrl?: string
): boolean {
    try {
        const actual = new URL(url);

        if (devUrl) {
            const expected = new URL(devUrl);

            return (
                actual.origin === expected.origin &&
                actual.pathname === expected.pathname
            );
        }

        return (
            actual.protocol === 'file:' &&
            rendererPath(fileURLToPath(actual)) === rendererPath(rendererFile)
        );
    } catch {
        return false;
    }
}

export function assertTrustedSender(
    event: IpcMainInvokeEvent,
    trusted: WebContents | undefined,
    rendererFile: string,
    devUrl?: string
) {
    if (
        !trusted ||
        event.sender !== trusted ||
        event.senderFrame !== trusted.mainFrame ||
        !isTrustedUrl(event.senderFrame.url, rendererFile, devUrl)
    ) {
        throw new Error('Untrusted IPC sender.');
    }
}
