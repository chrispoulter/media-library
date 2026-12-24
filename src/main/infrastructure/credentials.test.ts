import { beforeEach, describe, expect, it, vi } from 'vitest';
import { safeStorage } from 'electron';
import { credentials } from './credentials';

vi.mock('electron', () => ({
    safeStorage: {
        isAsyncEncryptionAvailable: vi.fn(),
        getSelectedStorageBackend: vi.fn(),
        encryptStringAsync: vi.fn(),
        decryptStringAsync: vi.fn(),
    },
}));

describe('credential storage', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(
            true
        );
        vi.mocked(safeStorage.getSelectedStorageBackend).mockReturnValue(
            'gnome_libsecret'
        );
    });

    it('stores the asynchronous encryption result as base64', async () => {
        const ciphertext = Buffer.from([0x12, 0x34, 0x56]);

        vi.mocked(safeStorage.encryptStringAsync).mockResolvedValue(ciphertext);
        await expect(credentials.encrypt('test-token')).resolves.toBe(
            ciphertext.toString('base64')
        );
        expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(
            'test-token'
        );
    });

    it('decodes stored ciphertext and returns the async decryption result and rotation flag', async () => {
        const ciphertext = Buffer.from([0x12, 0x34, 0x56]);

        const result = { result: 'test-token', shouldReEncrypt: true };

        vi.mocked(safeStorage.decryptStringAsync).mockResolvedValue(result);
        await expect(
            credentials.decrypt(ciphertext.toString('base64'))
        ).resolves.toEqual(result);
        expect(safeStorage.decryptStringAsync).toHaveBeenCalledWith(ciphertext);
    });

    it('refuses to use storage when encryption is unavailable', async () => {
        vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(
            false
        );
        await expect(credentials.encrypt('test-token')).rejects.toThrow(
            'Secure credential storage'
        );
        await expect(credentials.decrypt('test')).rejects.toThrow(
            'Secure credential storage'
        );
        expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
        expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
    });

    it.each(['win32', 'darwin', 'linux'] as const)(
        'accepts available secure storage on %s',
        async (platform) => {
            const originalPlatform = process.platform;

            Object.defineProperty(process, 'platform', { value: platform });

            try {
                const ciphertext = Buffer.from([0x12, 0x34, 0x56]);

                vi.mocked(safeStorage.encryptStringAsync).mockResolvedValue(
                    ciphertext
                );

                await expect(credentials.encrypt('test-token')).resolves.toBe(
                    ciphertext.toString('base64')
                );

                if (platform === 'linux') {
                    expect(
                        safeStorage.getSelectedStorageBackend
                    ).toHaveBeenCalledOnce();
                } else {
                    expect(
                        safeStorage.getSelectedStorageBackend
                    ).not.toHaveBeenCalled();
                }
            } finally {
                Object.defineProperty(process, 'platform', {
                    value: originalPlatform,
                });
            }
        }
    );

    it('rejects the insecure Linux basic_text backend', async () => {
        const originalPlatform = process.platform;

        Object.defineProperty(process, 'platform', { value: 'linux' });

        try {
            vi.mocked(safeStorage.getSelectedStorageBackend).mockReturnValue(
                'basic_text'
            );

            await expect(credentials.encrypt('test-token')).rejects.toThrow(
                'Secure credential storage'
            );
            await expect(credentials.decrypt('test')).rejects.toThrow(
                'Secure credential storage'
            );

            expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
            expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
        } finally {
            Object.defineProperty(process, 'platform', {
                value: originalPlatform,
            });
        }
    });
});
