import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetadataStore } from './metadata-store';

vi.mock('../../infrastructure/credentials', () => ({
    credentials: {
        encrypt: async (value: string) => Buffer.from(value).toString('base64'),
        decrypt: async (value: string) => ({
            result: Buffer.from(value, 'base64').toString(),
            shouldReEncrypt: false,
        }),
    },
}));

vi.mock('../../infrastructure/logger', () => ({ log: { warn: vi.fn() } }));

describe('metadata provider storage', () => {
    let directory: string;

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'metadata-store-'));
    });

    afterEach(async () => {
        await rm(directory, { recursive: true, force: true });
    });

    it('keeps cached metadata and credentials separate for each provider', async () => {
        const tmdb = new MetadataStore(directory, 'tmdb');
        const other = new MetadataStore(directory, 'other');
        const signal = new AbortController().signal;

        tmdb.saveEntries({ title: { overview: 'TMDB description' } });
        other.saveEntries({ title: { overview: 'Other description' } });
        await tmdb.setToken('tmdb-secret');
        await other.setToken('other-secret');

        expect(new MetadataStore(directory, 'tmdb').getEntries()).toEqual({
            title: { overview: 'TMDB description' },
        });

        expect(new MetadataStore(directory, 'other').getEntries()).toEqual({
            title: { overview: 'Other description' },
        });

        expect(await tmdb.getToken(signal)).toBe('tmdb-secret');
        expect(await other.getToken(signal)).toBe('other-secret');
        expect(
            await readFile(join(directory, 'media-credentials.json'), 'utf8')
        ).not.toContain('tmdb-secret');

        await tmdb.setToken('');
        expect(tmdb.hasToken()).toBe(false);
        expect(other.hasToken()).toBe(true);
        expect(await other.getToken(signal)).toBe('other-secret');
    });

    it('rejects unsafe provider identifiers', () => {
        expect(() => new MetadataStore(directory, '../settings')).toThrow(
            'Invalid metadata provider ID'
        );
    });
});
