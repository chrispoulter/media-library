// Main-process adapter. Store only the returned ciphertext, never the plaintext.
// Used for the optional TMDB API read access token.
import { safeStorage } from 'electron';

function requireEncryption() {
  if (
    !safeStorage.isEncryptionAvailable() ||
    (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
  ) {
    throw new Error('Secure credential storage is unavailable on this device.');
  }
}
export const credentials = {
  encrypt(value: string): string {
    requireEncryption();
    return safeStorage.encryptString(value).toString('base64');
  },
  decrypt(value: string): string {
    requireEncryption();
    return safeStorage.decryptString(Buffer.from(value, 'base64'));
  },
};
