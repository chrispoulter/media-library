import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    _electron,
    test as base,
    type ElectronApplication,
    type Page,
} from '@playwright/test';

interface SampleLibrary {
    userData: string;
    movies: string;
    tv: string;
    posterFile: string;
    configure(): Promise<void>;
}

export const test = base.extend<{
    library: SampleLibrary;
    launch: () => Promise<ElectronApplication>;
}>({
    // Playwright requires fixture dependencies to be destructured.
    // eslint-disable-next-line no-empty-pattern
    library: async ({}, use) => {
        const userData = await mkdtemp(join(tmpdir(), 'media-library-'));
        const movies = join(userData, 'movies');
        const tv = join(userData, 'tv');
        const posterFile = 'example.png';
        const poster = 'https://image.tmdb.org/t/p/w342/' + posterFile;

        try {
            await mkdir(movies);
            await mkdir(tv);
            await writeFile(join(movies, 'Example.Movie.2024.mkv'), '');
            const olderMovie = join(movies, 'Another.Movie.2023.mkv');
            await writeFile(olderMovie, '');
            await utimes(
                olderMovie,
                new Date('2023-01-01'),
                new Date('2023-01-01')
            );
            await writeFile(join(tv, 'Sample.Show.S01E02.Second.mkv'), '');

            // Seed local metadata and artwork. Tests never call TMDB.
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
                        [JSON.stringify([
                            'v2',
                            'movie',
                            'example movie',
                            '2024',
                        ])]: { poster },
                        [JSON.stringify([
                            'v2',
                            'tv',
                            'sample show',
                            undefined,
                        ])]: { poster },
                    },
                })
            );

            await use({
                userData,
                movies,
                tv,
                posterFile,
                async configure() {
                    await writeFile(
                        join(userData, 'settings.json'),
                        JSON.stringify({
                            theme: 'system',
                            moviesDirectory: movies,
                            tvShowsDirectory: tv,
                        })
                    );
                },
            });
        } finally {
            await rm(userData, { recursive: true, force: true });
        }
    },
    launch: async ({ library }, use) => {
        const apps: ElectronApplication[] = [];

        try {
            await use(async () => {
                const app = await _electron.launch({
                    args: ['.'],
                    env: {
                        ...process.env,
                        MEDIA_LIBRARY_TEST_USER_DATA: library.userData,
                    },
                });
                apps.push(app);
                return app;
            });
        } finally {
            for (const app of apps.reverse()) {
                await app.close().catch(() => undefined);
            }
        }
    },
});

export { expect } from '@playwright/test';

export async function openSettings(page: Page) {
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
}
