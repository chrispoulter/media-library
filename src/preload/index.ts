import { contextBridge, ipcRenderer } from 'electron';
import {
    channels,
    type DesktopApi,
    type UpdateState,
} from '../shared/contracts';
import type { LibrarySnapshot } from '../shared/library';

const api: DesktopApi = {
    library: {
        get: () => ipcRenderer.invoke(channels.libraryGet),
        refresh: (force = false) =>
            ipcRenderer.invoke(channels.libraryRefresh, force),
        play: (id) => ipcRenderer.invoke(channels.libraryPlay, id),
        selectDirectory: () => ipcRenderer.invoke(channels.selectDirectory),
        metadataProvider: () => ipcRenderer.invoke(channels.metadataProvider),
        hasToken: () => ipcRenderer.invoke(channels.tokenGet),
        setToken: (token) => ipcRenderer.invoke(channels.tokenSet, token),
        subscribe: (listener) => {
            const wrapper = (
                _event: Electron.IpcRendererEvent,
                state: LibrarySnapshot
            ) => listener(state);

            ipcRenderer.on(channels.libraryChanged, wrapper);

            return () =>
                ipcRenderer.removeListener(channels.libraryChanged, wrapper);
        },
    },
    settings: {
        get: () => ipcRenderer.invoke(channels.settingsGet),
        save: (settings) => ipcRenderer.invoke(channels.settingsSave, settings),
    },
    app: {
        info: () => ipcRenderer.invoke(channels.appInfo),
        openLogs: () => ipcRenderer.invoke(channels.openLogs),
        reportError: (message) =>
            ipcRenderer.invoke(channels.reportError, message),
    },
    updates: {
        get: () => ipcRenderer.invoke(channels.updatesGet),
        check: () => ipcRenderer.invoke(channels.updatesCheck),
        download: () => ipcRenderer.invoke(channels.updatesDownload),
        install: () => ipcRenderer.invoke(channels.updatesInstall),
        subscribe: (listener) => {
            const wrapper = (
                _event: Electron.IpcRendererEvent,
                state: UpdateState
            ) => listener(state);

            ipcRenderer.on(channels.updatesChanged, wrapper);

            return () =>
                ipcRenderer.removeListener(channels.updatesChanged, wrapper);
        },
    },
};

contextBridge.exposeInMainWorld('api', api);
