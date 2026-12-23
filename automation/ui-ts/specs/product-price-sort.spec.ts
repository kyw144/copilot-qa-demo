import { expect, test, type Locator } from '@playwright/test';

async function expectPricesInOrder(priceLabels: Locator, direction: 'asc' | 'desc') {
  await expect(async () => {
    const prices = (await priceLabels.allTextContents()).map(label =>
      Number.parseFloat(label.replace(/[$,]/g, '')),
    );

    expect(prices.every(Number.isFinite), 'Every displayed price is numeric').toBe(true);
    expect(new Set(prices).size, 'The catalog has different prices to sort').toBeGreaterThan(1);

    const expectedOrder = [...prices].sort((first, second) =>
      direction === 'asc' ? first - second : second - first,
    );
    expect(prices).toEqual(expectedOrder);
  }).toPass({ timeout: 10_000 });
}

// Toolshop does not carry the Qase example products; check the same rule using visible catalog prices.
test('Price sorting still orders by price after the name-sort fix', { tag: '@SHOPQA-3' }, async ({ page }) => {
  const sort = page.getByTestId('sort');
  const prices = page.getByTestId('product-price');

  await test.step('Open the product list', async () => {
    await page.goto('/');
    await expect(prices.first()).toBeVisible();
  });

  await test.step('Choose "Price (Low - High)" in the sort drop-down', async () => {
    await sort.selectOption('price,asc');
    await expectPricesInOrder(prices, 'asc');
  });

  await test.step('Choose "Price (High - Low)" in the sort drop-down', async () => {
    await sort.selectOption('price,desc');
    await expectPricesInOrder(prices, 'desc');
  });
});
