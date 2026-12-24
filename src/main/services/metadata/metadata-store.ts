import { join } from 'node:path';
import Store from 'electron-store';
import type { Metadata } from '../../../shared/library';
import { credentials } from '../../infrastructure/credentials';
import { log } from '../../infrastructure/logger';

export class MetadataStore {
    private readonly cache: Store<{ entries: Record<string, Metadata> }>;
    private readonly secrets: Store<{ tokens: Record<string, string> }>;

    constructor(
        userData: string,
        private readonly providerId: string
    ) {
        if (!/^[a-z][a-z0-9-]*$/.test(providerId)) {
            throw new Error('Invalid metadata provider ID.');
        }

        this.cache = new Store({
            name: providerId,
            cwd: join(userData, 'metadata'),
            defaults: { entries: {} },
        });

        this.secrets = new Store({
            name: 'media-credentials',
            cwd: userData,
            defaults: { tokens: {} },
        });
    }

    getEntries() {
        return this.cache.get('entries');
    }

    saveEntries(entries: Record<string, Metadata>) {
        this.cache.set('entries', entries);
    }

    private encryptedToken() {
        const tokens = this.secrets.get('tokens');

        return Object.hasOwn(tokens, this.providerId)
            ? tokens[this.providerId]
            : '';
    }

    hasToken() {
        return Boolean(this.encryptedToken());
    }

    private saveEncryptedToken(value: string) {
        this.secrets.set('tokens', {
            ...this.secrets.get('tokens'),
            [this.providerId]: value,
        });
    }

    async setToken(value: string) {
        this.saveEncryptedToken(value ? await credentials.encrypt(value) : '');
    }

    async getToken(signal: AbortSignal) {
        const encrypted = this.encryptedToken();
        const { result, shouldReEncrypt } =
            await credentials.decrypt(encrypted);

        signal.throwIfAborted();

        if (shouldReEncrypt) {
            try {
                const updated = await credentials.encrypt(result);

                if (!signal.aborted && this.encryptedToken() === encrypted) {
                    this.saveEncryptedToken(updated);
                }
            } catch {
                log.warn('Unable to refresh encrypted metadata credentials.');
            }
        }

        signal.throwIfAborted();

        return result;
    }
}
