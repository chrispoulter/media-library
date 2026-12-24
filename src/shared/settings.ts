import { z } from 'zod';

export const settingsSchema = z
  .object({
    theme: z.enum(['system', 'light', 'dark']),
    displayName: z.string().trim().max(80),
  })
  .strict();

export type Settings = z.infer<typeof settingsSchema>;
export const defaultSettings: Settings = { theme: 'system', displayName: '' };
