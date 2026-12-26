import { expect, openSettings, test } from './fixtures';

test('saves media folders and restores settings and cached posters on restart', async ({
    library,
    launch,
}) => {
    const app = await launch();
    let page = await app.firstWindow();
    await openSettings(page);
    await page.getByLabel('Theme').selectOption('dark');
    await page.getByLabel('Movies folder').fill(library.movies);
    await page.getByLabel('TV shows folder').fill(library.tv);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page
        .getByRole('link', { name: 'Recently added', exact: true })
        .click();
    await expect(
        page.getByRole('heading', { name: 'Example Movie' })
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Sample Show' })
    ).toBeVisible();
    await app.close();

    const restarted = await launch();
    page = await restarted.firstWindow();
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
                        (image) => (image as HTMLImageElement).naturalWidth > 0
                    )
                )
        )
        .toBe(true);
    await openSettings(page);
    await expect(page.getByLabel('Theme')).toHaveValue('dark');
    await expect(page.getByLabel('Movies folder')).toHaveValue(library.movies);
    await expect(page.getByLabel('TV shows folder')).toHaveValue(library.tv);
});
