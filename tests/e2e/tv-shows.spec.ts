import { realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('browses TV seasons and episodes, displaying the actual file path', async ({
    library,
    launch,
}) => {
    await writeFile(join(library.tv, 'Sample.Show.S00E01.Bonus.mkv'), '');
    await writeFile(join(library.tv, 'Sample.Show.S02E01.New.Season.mkv'), '');
    await library.configure();
    const app = await launch();
    const page = await app.firstWindow();

    await page.getByRole('link', { name: 'TV shows', exact: true }).click();
    await expect(page.getByLabel('Sort titles')).toHaveValue('name');
    await page.getByRole('link', { name: /Sample Show/ }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'Specials',
        'Season 1',
        'Season 2',
    ]);
    const specials = page.locator('section').filter({
        has: page.getByRole('heading', { name: 'Specials', exact: true }),
    });
    const seasonOne = page.locator('section').filter({
        has: page.getByRole('heading', { name: 'Season 1', exact: true }),
    });
    const seasonTwo = page.locator('section').filter({
        has: page.getByRole('heading', { name: 'Season 2', exact: true }),
    });
    await expect(specials.getByText('Bonus', { exact: true })).toBeVisible();
    await expect(seasonOne.getByText('Second', { exact: true })).toBeVisible();
    await expect(
        seasonTwo.getByText('New Season', { exact: true })
    ).toBeVisible();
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
