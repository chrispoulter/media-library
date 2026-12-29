import type { IpcMainInvokeEvent, WebContents } from 'electron';

// This does not check the page's URL: window.ts must keep blocking navigation.
export function assertTrustedSender(
    event: IpcMainInvokeEvent,
    trusted: WebContents | undefined
) {
    if (!trusted || event.senderFrame !== trusted.mainFrame) {
        throw new Error('Untrusted IPC sender.');
    }
}
