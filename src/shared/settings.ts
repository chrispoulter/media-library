import { z } from 'zod';

export const settingsSchema = z
  .object({
    theme: z.enum(['system', 'light', 'dark']),
    displayName: z.string().trim().max(80),
    moviesDirectory: z.string().max(4096),
    tvShowsDirectory: z.string().max(4096),
  })
  .strict();

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = {
  theme: 'system',
  displayName: '',
  moviesDirectory: '',
  tvShowsDirectory: '',
};
