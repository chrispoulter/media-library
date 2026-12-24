import { safeStorage } from 'electron';

async function requireEncryption() {
    if (
        !(await safeStorage.isAsyncEncryptionAvailable()) ||
        (process.platform === 'linux' &&
            safeStorage.getSelectedStorageBackend() === 'basic_text')
    ) {
        throw new Error(
            'Secure credential storage is unavailable on this device.'
        );
    }
}

export const credentials = {
    async encrypt(value: string): Promise<string> {
        await requireEncryption();
        return (await safeStorage.encryptStringAsync(value)).toString('base64');
    },

    async decrypt(
        value: string
    ): Promise<Electron.DecryptStringAsyncReturnValue> {
        await requireEncryption();
        return safeStorage.decryptStringAsync(Buffer.from(value, 'base64'));
    },
};
