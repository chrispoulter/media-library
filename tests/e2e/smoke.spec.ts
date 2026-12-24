import {
    mkdir,
    mkdtemp,
    readFile,
    realpath,
    rm,
    utimes,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { _electron, expect, test } from '@playwright/test';

test('scans media, browses episodes, and restores settings after restart', async () => {
    const userData = await mkdtemp(join(tmpdir(), 'media-library-'));

    const movies = join(userData, 'movies');

    const tv = join(userData, 'tv');

    await mkdir(movies);
    await mkdir(tv);
    await writeFile(join(movies, 'Example.Movie.2024.mkv'), '');

    const olderMovie = join(movies, 'Another.Movie.2023.mkv');

    await writeFile(olderMovie, '');
    await utimes(olderMovie, new Date('2023-01-01'), new Date('2023-01-01'));
    await writeFile(join(tv, 'Sample.Show.S01E02.Second.mkv'), '');

    // Seed a local poster and its metadata, so the test never needs TMDB or a real credential.
    const poster = 'https://image.tmdb.org/t/p/w342/example.png';
    const posterFile = 'example.png';

    await mkdir(join(userData, 'posters', 'tmdb'), { recursive: true });
    await mkdir(join(userData, 'metadata'), { recursive: true });
    await writeFile(
        join(userData, 'posters', 'tmdb', posterFile),
        Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==',
            'base64'
        )
    );
    await writeFile(
        join(userData, 'metadata', 'tmdb.json'),
        JSON.stringify({
            entries: {
                [JSON.stringify(['v2', 'movie', 'example movie', '2024'])]: {
                    poster,
                },
                [JSON.stringify(['v2', 'tv', 'sample show', undefined])]: {
                    poster,
                },
            },
        })
    );

    const launch = () =>
        _electron.launch({
            args: ['.'],
            env: { ...process.env, MEDIA_LIBRARY_TEST_USER_DATA: userData },
        });

    let app: Awaited<ReturnType<typeof launch>> | undefined;

    try {
        app = await launch();

        let page = await app.firstWindow();

        await page.emulateMedia({ colorScheme: 'light' });
        await expect(
            page.getByRole('heading', { name: 'Recently added' })
        ).toBeVisible();
        await expect(page.getByLabel('Sort titles')).toHaveValue('recent');

        if (process.platform !== 'darwin') {
            const window = await app.browserWindow(page);

            expect(
                await window.evaluate((win) => win.isMenuBarAutoHide())
            ).toBe(true);
            expect(await window.evaluate((win) => win.isMenuBarVisible())).toBe(
                false
            );
            await window.dispose();
        }

        await page.getByRole('link', { name: 'Settings', exact: true }).click();

        const secureStorageAvailable = await app.evaluate(
            async ({ safeStorage }) =>
                (await safeStorage.isAsyncEncryptionAvailable()) &&
                (process.platform !== 'linux' ||
                    safeStorage.getSelectedStorageBackend() !== 'basic_text')
        );

        // With no media folders configured, this exercises credentials without calling TMDB.
        await page
            .getByLabel('TMDB read access token')
            .fill('test-token-not-a-real-credential');
        await page
            .getByRole('button', { name: 'Save token', exact: true })
            .click();

        if (secureStorageAvailable) {
            await expect(
                page.getByText('TMDB token saved', { exact: true })
            ).toBeVisible();

            await page
                .getByRole('link', { name: 'Recently added', exact: true })
                .click();
            await expect(
                page.getByText('Metadata up to date.', { exact: true })
            ).toBeVisible();

            await page
                .getByRole('link', { name: 'Settings', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Remove token', exact: true })
                .click();
            await expect(
                page.getByText('TMDB token removed', { exact: true })
            ).toBeVisible();
        } else {
            await expect(
                page.getByText(
                    'Could not update token. Check that secure credential storage is available.',
                    { exact: true }
                )
            ).toBeVisible();

            await expect(
                page.getByRole('button', { name: 'Remove token', exact: true })
            ).toBeDisabled();

            await expect(
                page.getByRole('button', { name: 'Fetch missing metadata' })
            ).toBeDisabled();

            await page.getByLabel('TMDB read access token').fill('');
        }

        const savedCredentials = await readFile(
            join(userData, 'media-credentials.json'),
            'utf8'
        ).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') {
                return '';
            }

            throw error;
        });

        expect(savedCredentials).not.toContain(
            'test-token-not-a-real-credential'
        );

        await page.getByLabel('Theme').selectOption('dark');
        await page.getByLabel('Movies folder').fill(movies);
        await page.getByLabel('TV shows folder').fill(tv);
        await page.getByRole('button', { name: 'Save settings' }).click();
        await expect(page.getByText('Settings saved')).toBeVisible();
        await expect(page.locator('html')).toHaveClass(/dark/);
        await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
            'data-sonner-theme',
            'dark'
        );
        await page.getByRole('link', { name: 'Movies', exact: true }).click();
        await expect(
            page.getByRole('heading', { name: 'Example Movie' })
        ).toBeVisible();
        await expect(page.getByLabel('Sort titles')).toHaveValue('name');
        await expect(page.locator('article h2')).toHaveText([
            'Another Movie',
            'Example Movie',
        ]);
        await page.getByLabel('Sort titles').selectOption('recent');
        await expect(page.locator('article h2')).toHaveText([
            'Example Movie',
            'Another Movie',
        ]);
        await page.getByRole('link', { name: /Example Movie/ }).click();
        await expect(
            page.getByRole('heading', { name: 'Example Movie' })
        ).toBeVisible();
        await expect(page.locator('img[src^="media-poster:"]')).toHaveAttribute(
            'src',
            'media-poster://cache/tmdb/' + posterFile
        );
        await expect
            .poll(() =>
                page
                    .locator('img[src^="media-poster:"]')
                    .evaluate((img: HTMLImageElement) => img.naturalWidth)
            )
            .toBe(1);
        await expect(
            page.getByText(
                await realpath(join(movies, 'Example.Movie.2024.mkv')),
                { exact: true }
            )
        ).toBeVisible();
        await page.getByRole('link', { name: 'Back to movies' }).click();
        await page.getByLabel('Search library').fill('not found');
        await expect(
            page.getByRole('heading', { name: 'No matching titles' })
        ).toBeVisible();
        await page.getByRole('link', { name: 'TV shows', exact: true }).click();
        await expect(page.getByLabel('Sort titles')).toHaveValue('name');
        await page.getByRole('link', { name: /Sample Show/ }).click();
        await expect(
            page.getByRole('heading', { name: 'Season 1' })
        ).toBeVisible();
        await expect(page.getByText('Second', { exact: true })).toBeVisible();
        await expect
            .poll(() =>
                page
                    .locator('img[src^="media-poster:"]')
                    .evaluate((img: HTMLImageElement) => img.naturalWidth)
            )
            .toBe(1);
        await expect(
            page.getByText(
                await realpath(join(tv, 'Sample.Show.S01E02.Second.mkv')),
                { exact: true }
            )
        ).toBeVisible();
        await app.close();

        const logs = await readFile(join(userData, 'logs', 'main.log'), 'utf8');

        expect(logs).toContain('Application started');
        expect(logs).toContain('Settings saved');
        expect(logs).toContain('Media scan completed');
        expect(logs).not.toContain('test-token-not-a-real-credential');
        app = await launch();
        page = await app.firstWindow();
        await expect(
            page.getByRole('heading', { name: 'Example Movie' })
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Sample Show' })
        ).toBeVisible();
        await expect(page.locator('img[src^="media-poster:"]')).toHaveCount(2);
        await expect
            .poll(() =>
                page
                    .locator('img[src^="media-poster:"]')
                    .evaluateAll((images) =>
                        images.every(
                            (image) =>
                                (image as HTMLImageElement).naturalWidth === 1
                        )
                    )
            )
            .toBe(true);
        await expect(page.locator('html')).toHaveClass(/dark/);
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.getByRole('link', { name: 'Settings', exact: true }).click();
        await page.getByLabel('Theme').selectOption('light');
        await page.getByRole('button', { name: 'Save settings' }).click();
        await expect(page.locator('html')).not.toHaveClass(/dark/);
        await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
            'data-sonner-theme',
            'light'
        );
        await page.getByLabel('Theme').selectOption('system');
        await page.getByRole('button', { name: 'Save settings' }).click();
        await expect(page.locator('html')).toHaveClass(/dark/);
        await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
            'data-sonner-theme',
            'dark'
        );
        await page.emulateMedia({ colorScheme: 'light' });
        await expect(page.locator('html')).not.toHaveClass(/dark/);
        await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
            'data-sonner-theme',
            'light'
        );
    } finally {
        await app?.close().catch(() => undefined);
        await rm(userData, { recursive: true, force: true });
    }
});
