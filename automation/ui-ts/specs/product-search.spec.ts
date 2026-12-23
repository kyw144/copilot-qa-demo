import { expect, test } from '@playwright/test';

test.describe('Product search', () => {
  test('searching for a product name lists only matching products', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('search-query').fill('pliers');
    await page.getByTestId('search-submit').click();

    await expect(page.getByTestId('search-caption')).toHaveText('Searched for: pliers');
    const names = page.getByTestId('product-name');
    await expect(names).not.toHaveCount(0);
    await expect(names.filter({ hasNotText: /pliers/i })).toHaveCount(0);
  });
});
