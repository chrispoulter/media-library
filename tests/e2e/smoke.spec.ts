import { _electron, expect, test } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('launches, saves settings, and restores them after restart', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'electron-starter-'));
  const launch = () =>
    _electron.launch({ args: ['.'], env: { ...process.env, STARTER_TEST_USER_DATA: userData } });
  let app = await launch();
  try {
    let page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Theme').selectOption('dark');
    await page.getByLabel('Display name').fill('Test user');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'Welcome, Test user' })).toBeVisible();
  } finally {
    await app.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true });
  }
});
