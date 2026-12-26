import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('browses TV seasons and episodes, displaying the actual file path', async ({
    library,
    launch,
}) => {
    await library.configure();
    const app = await launch();
    const page = await app.firstWindow();

    await page.getByRole('link', { name: 'TV shows', exact: true }).click();
    await expect(page.getByLabel('Sort titles')).toHaveValue('name');
    await page.getByRole('link', { name: /Sample Show/ }).click();
    await expect(page.getByRole('heading', { name: 'Season 1' })).toBeVisible();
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
            await realpath(join(library.tv, 'Sample.Show.S01E02.Second.mkv')),
            { exact: true }
        )
    ).toBeVisible();
});
