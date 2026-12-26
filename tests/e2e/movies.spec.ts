import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('browses, sorts and searches movies, displaying the actual file path', async ({
    library,
    launch,
}) => {
    await library.configure();
    const app = await launch();
    const page = await app.firstWindow();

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
        'media-poster://cache/tmdb/' + library.posterFile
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
            await realpath(join(library.movies, 'Example.Movie.2024.mkv')),
            { exact: true }
        )
    ).toBeVisible();
    await page.getByRole('link', { name: 'Back to movies' }).click();
    await page.getByLabel('Search library').fill('not found');
    await expect(
        page.getByRole('heading', { name: 'No matching titles' })
    ).toBeVisible();
});
