import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, openSettings, test } from './fixtures';

test('stores credentials securely or reports unavailable secure storage', async ({
    launch,
    library,
}) => {
    const app = await launch();
    const page = await app.firstWindow();
    await openSettings(page);

    const available = await app.evaluate(
        async ({ safeStorage }) =>
            (await safeStorage.isAsyncEncryptionAvailable()) &&
            (process.platform !== 'linux' ||
                safeStorage.getSelectedStorageBackend() !== 'basic_text')
    );
    const token = 'test-token-not-a-real-credential';
    // No folders are configured, so the credential never triggers a network request.
    await page.getByLabel('TMDB read access token').fill(token);
    await page.getByRole('button', { name: 'Save token', exact: true }).click();

    if (available) {
        await expect(
            page.getByText('TMDB token saved', { exact: true })
        ).toBeVisible();
        const encrypted = await readFile(
            join(library.userData, 'media-credentials.json'),
            'utf8'
        );
        expect(encrypted).not.toContain(token);
        await page
            .getByRole('link', { name: 'Recently added', exact: true })
            .click();
        await expect(
            page.getByText('Metadata up to date.', { exact: true })
        ).toBeVisible();
        await openSettings(page);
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
    }

    await app.close();
    const logs = await readFile(
        join(library.userData, 'logs', 'main.log'),
        'utf8'
    );
    expect(logs).not.toContain(token);
});
