import { describe, expect, it } from 'vitest';
import type { IpcMainInvokeEvent, WebContents } from 'electron';
import { assertTrustedSender } from './security';

describe('IPC sender trust', () => {
    const mainFrame = {} as Electron.WebFrameMain;
    const trusted = { mainFrame } as WebContents;
    const eventFrom = (senderFrame: Electron.WebFrameMain | null) =>
        ({ senderFrame }) as IpcMainInvokeEvent;

    it('accepts the main frame of the trusted window', () => {
        expect(() =>
            assertTrustedSender(eventFrom(mainFrame), trusted)
        ).not.toThrow();
    });

    it('rejects other frames, destroyed frames and a missing window', () => {
        const otherFrame = {} as Electron.WebFrameMain;

        expect(() =>
            assertTrustedSender(eventFrom(otherFrame), trusted)
        ).toThrow();
        expect(() => assertTrustedSender(eventFrom(null), trusted)).toThrow();
        expect(() =>
            assertTrustedSender(eventFrom(mainFrame), undefined)
        ).toThrow();
    });
});
