import { app, ipcMain, type WebContents } from 'electron';
import { z } from 'zod';
import { channels } from '../../shared/contracts';
import type { SettingsService } from '../services/settings.service';
import type { UpdateService } from '../services/update.service';
import { log, openLogs } from '../infrastructure/logger';
import { assertTrustedSender } from '../app/security';

export function registerHandlers(deps: {
  settings: SettingsService;
  updates: UpdateService;
  getContents: () => WebContents | undefined;
  rendererFile: string;
  devUrl?: string;
}) {
  const handle = (channel: string, handler: (input: unknown) => unknown) => {
    ipcMain.handle(channel, async (event, input: unknown) => {
      assertTrustedSender(event, deps.getContents(), deps.rendererFile, deps.devUrl);
      return handler(input);
    });
  };
  handle(channels.settingsGet, () => deps.settings.get());
  handle(channels.settingsSave, (input) => deps.settings.save(input));
  handle(channels.appInfo, () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    development: !app.isPackaged,
  }));
  handle(channels.openLogs, () => openLogs());
  handle(channels.reportError, (input) => {
    log.error('Renderer error:', z.string().max(2000).parse(input));
  });
  handle(channels.updatesGet, () => deps.updates.get());
  handle(channels.updatesCheck, () => deps.updates.check());
  handle(channels.updatesDownload, () => deps.updates.download());
  handle(channels.updatesInstall, () => deps.updates.install());
}
