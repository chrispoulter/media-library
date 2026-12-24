import type { LibrarySnapshot } from './library';
import type { Settings } from './settings';

export const channels = {
    libraryGet: 'library:get',
    libraryRefresh: 'library:refresh',
    libraryChanged: 'library:changed',
    libraryPlay: 'library:play',
    selectDirectory: 'library:select-directory',
    metadataProvider: 'library:metadata-provider',
    tokenGet: 'library:token-get',
    tokenSet: 'library:token-set',
    settingsGet: 'settings:get',
    settingsSave: 'settings:save',
    appInfo: 'app:info',
    openLogs: 'app:open-logs',
    reportError: 'app:report-error',
    updatesGet: 'updates:get',
    updatesCheck: 'updates:check',
    updatesDownload: 'updates:download',
    updatesInstall: 'updates:install',
    updatesChanged: 'updates:changed',
} as const;

export interface MetadataProviderInfo {
    id: string;
    name: string;
    attribution?: string;
    credential?: {
        label: string;
        description: string;
        placeholder: string;
    };
}

export interface AppInfo {
    name: string;
    version: string;
    platform: string;
    development: boolean;
}

export type UpdateState = {
    status:
        | 'disabled'
        | 'idle'
        | 'checking'
        | 'available'
        | 'current'
        | 'downloading'
        | 'ready'
        | 'error';
    version?: string;
    progress?: number;
    message?: string;
};

export interface DesktopApi {
    library: {
        get(): Promise<LibrarySnapshot>;
        refresh(force?: boolean): Promise<void>;
        play(id: string): Promise<void>;
        selectDirectory(): Promise<string | undefined>;
        metadataProvider(): Promise<MetadataProviderInfo>;
        hasToken(): Promise<boolean>;
        setToken(token: string): Promise<boolean>;
        subscribe(listener: (state: LibrarySnapshot) => void): () => void;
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
        get(): Promise<UpdateState>;
        check(): Promise<void>;
        download(): Promise<void>;
        install(): Promise<void>;
        subscribe(listener: (state: UpdateState) => void): () => void;
    };
}
