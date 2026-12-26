import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('starts on Recently added with the native menu hidden where supported', async ({
    launch,
    library,
}) => {
    const app = await launch();
    const page = await app.firstWindow();

    await expect(
        page.getByRole('heading', { name: 'Recently added' })
    ).toBeVisible();
    await expect(page.getByLabel('Sort titles')).toHaveValue('recent');

    if (process.platform !== 'darwin') {
        const window = await app.browserWindow(page);
        expect(await window.evaluate((win) => win.isMenuBarAutoHide())).toBe(
            true
        );
        expect(await window.evaluate((win) => win.isMenuBarVisible())).toBe(
            false
        );
        await window.dispose();
    }

    await app.close();
    const logs = await readFile(
        join(library.userData, 'logs', 'main.log'),
        'utf8'
    );
    expect(logs).toContain('Application started');
});
