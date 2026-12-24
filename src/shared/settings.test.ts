import { describe, expect, it } from 'vitest';

import {
    settingsSchema,
    storedSettingsSchema,
    defaultSettings,
} from './settings';

describe('settings contract', () => {
    it('accepts defaults', () =>
        expect(settingsSchema.parse(defaultSettings)).toEqual(defaultSettings));

    it('preserves supported preferences and drops obsolete stored keys', () => {
        const settings = {
            ...defaultSettings,
            theme: 'dark',
            moviesDirectory: 'movies',
        };

        expect(
            storedSettingsSchema.parse({ ...settings, obsolete: 'old value' })
        ).toEqual(settings);
    });

    it('rejects invalid values and unexpected keys', () => {
        expect(
            settingsSchema.safeParse({ ...defaultSettings, theme: 'invalid' })
                .success
        ).toBe(false);
        expect(
            settingsSchema.safeParse({ ...defaultSettings, admin: true })
                .success
        ).toBe(false);
    });
});
