import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isTrustedUrl } from './security';

const file = resolve('out/renderer/index.html');

describe('IPC sender URL trust', () => {
    it('accepts the packaged renderer and hash routing', () =>
        expect(
            isTrustedUrl(pathToFileURL(file).href + '#/settings', file)
        ).toBe(true));

    it.runIf(process.platform === 'win32')(
        'accepts differing drive-letter case without trusting another file',
        () => {
            const lower = file.replace(/^[A-Z]:/i, (drive) =>
                drive.toLowerCase()
            );
            const upper = file.replace(/^[A-Z]:/i, (drive) =>
                drive.toUpperCase()
            );
            expect(isTrustedUrl(pathToFileURL(upper).href, lower)).toBe(true);
            expect(isTrustedUrl(pathToFileURL(lower).href, upper)).toBe(true);
            expect(
                isTrustedUrl(pathToFileURL(upper + '.other').href, lower)
            ).toBe(false);
        }
    );

    it('rejects other files and remote URLs', () => {
        expect(
            isTrustedUrl(pathToFileURL(resolve('other.html')).href, file)
        ).toBe(false);
        expect(isTrustedUrl('https://example.com', file)).toBe(false);
    });

    it('accepts only the exact development origin and path', () => {
        const dev = 'http://localhost:5173/';
        expect(isTrustedUrl(dev + '#/settings', file, dev)).toBe(true);
        expect(isTrustedUrl('http://localhost:5174/', file, dev)).toBe(false);
        expect(isTrustedUrl(dev + 'untrusted', file, dev)).toBe(false);
    });
});
