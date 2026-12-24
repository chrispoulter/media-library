import Store from 'electron-store';

import { defaultSettings, settingsSchema, type Settings } from '../../shared/settings';
import { log } from '../infrastructure/logger';

export class SettingsService {
  private readonly store = new Store<Settings>({ name: 'settings', defaults: defaultSettings });

  get(): Settings {
    const result = settingsSchema.safeParse(this.store.store);

    if (result.success) {
      return result.data;
    }

    log.warn('Stored settings are invalid; using defaults.');

    return { ...defaultSettings };
  }

  save(value: unknown): Settings {
    const settings = settingsSchema.parse(value);

    this.store.store = settings;

    return settings;
  }
}
