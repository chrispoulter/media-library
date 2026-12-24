import { app, dialog, ipcMain, type WebContents } from 'electron';
import { z } from 'zod';

import type { LibraryService } from '../services/library.service';
import { channels } from '../../shared/contracts';
import type { SettingsService } from '../services/settings.service';
import type { UpdateService } from '../services/update.service';
import { log, openLogs } from '../infrastructure/logger';
import { assertTrustedSender } from '../app/security';

export function registerHandlers(deps: {
    settings: SettingsService;
    library: LibraryService;
    updates: UpdateService;
    getContents: () => WebContents | undefined;
    rendererFile: string;
    devUrl?: string;
}) {
    const handle = (channel: string, handler: (input: unknown) => unknown) => {
        ipcMain.handle(channel, async (event, input: unknown) => {
            assertTrustedSender(
                event,
                deps.getContents(),
                deps.rendererFile,
                deps.devUrl
            );

            return handler(input);
        });
    };

    handle(channels.settingsGet, () => deps.settings.get());

    handle(channels.settingsSave, (input) => {
        const before = deps.settings.get();

        const after = deps.settings.save(input);

        const changed = (
            Object.keys(after) as Array<keyof typeof after>
        ).filter((key) => before[key] !== after[key]);

        log.info('Settings saved', { changed });

        if (
            before.moviesDirectory !== after.moviesDirectory ||
            before.tvShowsDirectory !== after.tvShowsDirectory
        ) {
            void deps.library.refresh();
        }

        return after;
    });

    handle(channels.libraryGet, () => deps.library.get());

    handle(channels.libraryRefresh, (input) => {
        void deps.library.refresh(z.boolean().parse(input));
    });

    handle(channels.libraryPlay, (input) =>
        deps.library.play(
            z
                .string()
                .regex(/^[a-f0-9]{32}$/)
                .parse(input)
        )
    );

    handle(channels.selectDirectory, async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openDirectory'],
        });

        return result.canceled ? undefined : result.filePaths[0];
    });

    handle(channels.metadataProvider, () => deps.library.getProviderInfo());

    handle(channels.tokenGet, () => deps.library.hasToken());

    handle(channels.tokenSet, (input) =>
        deps.library.setToken(z.string().trim().max(4096).parse(input))
    );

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
