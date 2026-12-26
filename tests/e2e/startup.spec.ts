import { expect, test } from './fixtures';

test('starts on Recently added', async ({ launch }) => {
    const app = await launch();
    const page = await app.firstWindow();

    await expect(
        page.getByRole('heading', { name: 'Recently added' })
    ).toBeVisible();
});
