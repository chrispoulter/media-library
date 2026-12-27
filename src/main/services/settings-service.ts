import Store from 'electron-store';
import {
    defaultSettings,
    settingsSchema,
    storedSettingsSchema,
    type Settings,
} from '../../shared/settings';
import { log } from '../infrastructure/logger';

export class SettingsService {
    private readonly store = new Store<Settings>({
        name: 'settings',
        defaults: defaultSettings,
    });

    get(): Settings {
        const stored = this.store.store;
        const result = storedSettingsSchema.safeParse(stored);

        if (result.success) {
            if (
                Object.keys(stored).length !== Object.keys(result.data).length
            ) {
                this.store.store = result.data;
            }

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
