import { contextBridge, ipcRenderer } from 'electron';
import { channels, type DesktopApi, type UpdateState } from '../shared/contracts';

const api: DesktopApi = {
  settings: {
    get: () => ipcRenderer.invoke(channels.settingsGet),
    save: (settings) => ipcRenderer.invoke(channels.settingsSave, settings),
  },
  app: {
    info: () => ipcRenderer.invoke(channels.appInfo),
    openLogs: () => ipcRenderer.invoke(channels.openLogs),
    reportError: (message) => ipcRenderer.invoke(channels.reportError, message),
  },
  updates: {
    get: () => ipcRenderer.invoke(channels.updatesGet),
    check: () => ipcRenderer.invoke(channels.updatesCheck),
    download: () => ipcRenderer.invoke(channels.updatesDownload),
    install: () => ipcRenderer.invoke(channels.updatesInstall),
    subscribe: (listener) => {
      const wrapper = (_event: Electron.IpcRendererEvent, state: UpdateState) => listener(state);
      ipcRenderer.on(channels.updatesChanged, wrapper);
      return () => ipcRenderer.removeListener(channels.updatesChanged, wrapper);
    },
  },
};
contextBridge.exposeInMainWorld('api', api);
