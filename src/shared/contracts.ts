import type { LibraryChange, LibrarySnapshot, RefreshMode } from './library';
import type { Settings } from './settings';

export const channels = {
    libraryGet: 'library:get',
    libraryRefresh: 'library:refresh',
    libraryChanged: 'library:changed',
    libraryPlay: 'library:play',
    selectDirectory: 'library:select-directory',
    tokenGet: 'library:token-get',
    tokenSet: 'library:token-set',
    settingsGet: 'settings:get',
    settingsSave: 'settings:save',
    appInfo: 'app:info',
    openLogs: 'app:open-logs',
    reportError: 'app:report-error',
    updatesCheck: 'updates:check',
} as const;

export interface AppInfo {
    name: string;
    version: string;
    platform: string;
    development: boolean;
}

export interface DesktopApi {
    library: {
        get(): Promise<LibrarySnapshot>;
        refresh(mode?: RefreshMode): Promise<void>;
        play(id: string): Promise<void>;
        selectDirectory(): Promise<string | undefined>;
        hasToken(): Promise<boolean>;
        setToken(token: string): Promise<boolean>;
        subscribe(listener: (state: LibraryChange) => void): () => void;
    };
    settings: {
        get(): Promise<Settings>;
        save(settings: Settings): Promise<Settings>;
    };
    app: {
        info(): Promise<AppInfo>;
        openLogs(): Promise<void>;
        reportError(message: string): Promise<void>;
    };
    updates: {
        check(): Promise<void>;
    };
}
