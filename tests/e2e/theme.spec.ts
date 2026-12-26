import { expect, openSettings, test } from './fixtures';

test('changes the application and toast themes and follows system preference', async ({
    launch,
}) => {
    const app = await launch();
    const page = await app.firstWindow();
    await page.emulateMedia({ colorScheme: 'dark' });
    await openSettings(page);
    await page.getByLabel('Theme').selectOption('dark');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('[data-sonner-toaster]')).toHaveAttribute(
        'data-sonner-theme',
        'dark'
    );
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
});
