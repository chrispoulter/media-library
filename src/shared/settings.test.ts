import { describe, expect, it } from 'vitest';

import { settingsSchema, defaultSettings } from './settings';

describe('settings contract', () => {
  it('accepts defaults', () =>
    expect(settingsSchema.parse(defaultSettings)).toEqual(defaultSettings));

  it('normalises names', () =>
    expect(
      settingsSchema.parse({ ...defaultSettings, theme: 'dark', displayName: ' Chris ' })
        .displayName,
    ).toBe('Chris'));

  it('rejects invalid values and unexpected keys', () => {
    expect(settingsSchema.safeParse({ theme: 'invalid', displayName: '' }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...defaultSettings, admin: true }).success).toBe(false);
  });
});
