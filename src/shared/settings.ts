import { z } from 'zod';

export const settingsSchema = z
    .object({
        theme: z.enum(['system', 'light', 'dark']),
        moviesDirectory: z.string().max(4096),
        tvShowsDirectory: z.string().max(4096),
    })
    .strict();

// Stored preferences may contain fields that are no longer supported.
export const storedSettingsSchema = z.object(settingsSchema.shape);

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = {
    theme: 'system',
    moviesDirectory: '',
    tvShowsDirectory: '',
};
