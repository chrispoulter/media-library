import type { Settings } from './settings';

export const channels = {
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

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  development: boolean;
}

export type UpdateState = {
  status:
    'disabled' | 'idle' | 'checking' | 'available' | 'current' | 'downloading' | 'ready' | 'error';
  version?: string;
  progress?: number;
  message?: string;
};

export interface DesktopApi {
  settings: { get(): Promise<Settings>; save(settings: Settings): Promise<Settings> };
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
