import { expect, test } from '@playwright/test';

test.describe('Amenity filter on /stays', () => {
  test('a shared link opens with the amenity chosen and it can be removed', async ({ page }) => {
    await page.goto('/stays?amenities=pool,helipad');
    const badge = page.getByRole('button', { name: 'Remove filter Swimming pool' });
    await expect(badge).toBeVisible();
    await badge.click();
    await expect(badge).toHaveCount(0);
    await expect(page).toHaveURL(/\/stays$/);
  });
});
