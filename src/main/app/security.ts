import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type { IpcMainInvokeEvent, WebContents } from 'electron';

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
            resolve(fileURLToPath(actual)) === resolve(rendererFile)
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
