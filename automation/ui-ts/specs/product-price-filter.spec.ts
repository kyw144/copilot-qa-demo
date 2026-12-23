import { expect, test, type Locator, type Page } from '@playwright/test';

function priceHandles(page: Page) {
  return {
    minimum: page.getByRole('slider', { name: 'ngx-slider', exact: true }),
    maximum: page.getByRole('slider', { name: 'ngx-slider-max', exact: true }),
  };
}

async function dragHandle(page: Page, handle: Locator, target: number) {
  await handle.scrollIntoViewIfNeeded();
  // Toolshop's horizontal slider insets the handle center by half a thumb at either end.
  const { x, y, startX } = await handle.evaluate((thumb, value) => {
    const bounds = thumb.getBoundingClientRect();
    const track = thumb.parentElement!.getBoundingClientRect();
    const minimum = Number(thumb.getAttribute('aria-valuemin'));
    const maximum = Number(thumb.getAttribute('aria-valuemax'));
    const ratio = (value - minimum) / (maximum - minimum);
    return {
      x: Math.round(track.left + bounds.width / 2 + ratio * (track.width - bounds.width)),
      y: bounds.top + bounds.height / 2,
      startX: bounds.left + bounds.width / 2,
    };
  }, target);
  await page.mouse.move(startX, y);
  await page.mouse.down();
  try {
    await page.mouse.move(x, y, { steps: 10 });
  } finally {
    await page.mouse.up();
  }
}

async function expectRange(page: Page, low: number, high: number) {
  const { minimum, maximum } = priceHandles(page);
  await expect(minimum).toHaveAttribute('aria-valuenow', String(low));
  await expect(maximum).toHaveAttribute('aria-valuenow', String(high));
}

test('Both handles select whole euros on the €0–€200 scale', { tag: '@SHOPQA-4' }, async ({ page }) => {
  const { minimum, maximum } = priceHandles(page);

  await test.step('Open the storefront and locate both handles', async () => {
    await page.goto('/');
    await expect(page.getByRole('slider')).toHaveCount(2);
    for (const handle of [minimum, maximum]) {
      await expect(handle).toBeVisible();
      await expect(handle).toHaveAttribute('aria-valuemin', '0');
      await expect(handle).toHaveAttribute('aria-valuemax', '200');
    }
  });

  await test.step('Drag the minimum to the left end', async () => {
    await dragHandle(page, minimum, 0);
    await expect(minimum).toHaveAttribute('aria-valuenow', '0');
  });

  await test.step('Move the minimum to the first value after zero', async () => {
    await dragHandle(page, minimum, 1);
    await expect(minimum).toHaveAttribute('aria-valuenow', '1');
  });

  await test.step('Drag the maximum to the right end', async () => {
    await dragHandle(page, maximum, 200);
    await expect(maximum).toHaveAttribute('aria-valuenow', '200');
  });

  await test.step('Move the maximum to the first value below 200', async () => {
    await dragHandle(page, maximum, 199);
    await expect(maximum).toHaveAttribute('aria-valuenow', '199');
  });

  await test.step('Release the minimum between 50 and 51', async () => {
    await dragHandle(page, minimum, 50.5);
    await expect(minimum).toHaveAttribute('aria-valuenow', /^(50|51)$/);
  });

  await test.step('Try to move the minimum past the left end', async () => {
    await dragHandle(page, minimum, -25);
    await expect.poll(async () => Number(await minimum.getAttribute('aria-valuenow') ?? NaN))
      .toBeGreaterThanOrEqual(0);
  });

  await test.step('Try to move the maximum past the right end', async () => {
    await dragHandle(page, maximum, 225);
    await expect.poll(async () => Number(await maximum.getAttribute('aria-valuenow') ?? NaN))
      .toBeLessThanOrEqual(200);
  });
});

test('A fresh product list starts with a €1 minimum and a €100 maximum', { tag: '@SHOPQA-5' }, async ({
  page,
  browser,
  baseURL,
}) => {
  await test.step('Open the storefront in a fresh browser session', async () => {
    await page.goto('/');
    await expectRange(page, 1, 100);
  });

  await test.step('Change the selected range to 10–80 using both handles', async () => {
    const { minimum, maximum } = priceHandles(page);
    await dragHandle(page, minimum, 10);
    await dragHandle(page, maximum, 80);
    await expectRange(page, 10, 80);
  });

  await test.step('Open the storefront in a separate clean browser context', async () => {
    const clean = await browser.newContext({ baseURL });
    try {
      const cleanPage = await clean.newPage();
      await cleanPage.goto('/');
      await expectRange(cleanPage, 1, 100);
    } finally {
      await clean.close();
    }
  });
});

async function afterFilterChange(page: Page, action: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/products' && response.ok()),
    action(),
  ]);
}

// Toolshop uses its own dollar-price catalogue, not the Qase fixtures. The products
// below distinguish the three filter groups, but do not cover exact-edge inclusion.
test('Price, category, and brand all constrain the same product list', { tag: '@SHOPQA-8' }, async ({ page }) => {
  const { minimum, maximum } = priceHandles(page);
  const categories = page.getByRole('group', { name: 'Categories' });
  const brands = page.getByRole('group', { name: 'Brands' });
  const pliers = categories.getByRole('checkbox', { name: 'Pliers', exact: true });
  const hammer = categories.getByRole('checkbox', { name: 'Hammer', exact: true });
  const forgeFlex = brands.getByRole('checkbox', { name: 'ForgeFlex Tools' });
  const mightyCraft = brands.getByRole('checkbox', { name: 'MightyCraft Hardware' });
  const names = page.getByTestId('product-name');
  const product = (name: string) => names.and(page.getByText(name, { exact: true }));

  await test.step('Open the catalogue with no category or brand selected', async () => {
    await page.goto('/');
    await expect(minimum).toBeVisible();
    await expect(maximum).toBeVisible();
    await expect(pliers).toBeVisible();
    await expect(forgeFlex).toBeVisible();
    await expect(categories.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(brands.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(product('Slip Joint Pliers')).toBeVisible();
    await expect(product('Bolt Cutters')).toBeVisible();
  });

  await test.step('Select the price range 10–40 with no category or brand', async () => {
    await afterFilterChange(page, () => dragHandle(page, minimum, 10));
    await afterFilterChange(page, () => dragHandle(page, maximum, 40));
    await expectRange(page, 10, 40);
    await expect(product('Combination Pliers')).toBeVisible();
    await expect(product('Hammer')).toBeVisible();
    await expect(product('Slip Joint Pliers')).toHaveCount(0);
    await expect(product('Bolt Cutters')).toHaveCount(0);
    await expect.poll(async () => {
      const prices = (await page.getByTestId('product-price').allTextContents())
        .map(label => Number(label.trim().replace(/[$,]/g, '')));
      return prices.length > 0 && prices.every(price => price >= 10 && price <= 40);
    }).toBe(true);
  });

  await test.step('Select Pliers and leave both brands unselected', async () => {
    await afterFilterChange(page, () => pliers.check());
    await expect(names).toHaveCount(3);
    for (const name of ['Combination Pliers', 'Pliers', 'Long Nose Pliers']) {
      await expect(product(name)).toBeVisible();
    }
  });

  await test.step('Select ForgeFlex Tools while keeping Pliers and the price range', async () => {
    await afterFilterChange(page, () => forgeFlex.check());
    await expect(names).toHaveCount(2);
    await expect(product('Combination Pliers')).toBeVisible();
    await expect(product('Pliers')).toBeVisible();
    await expect(product('Long Nose Pliers')).toHaveCount(0);
    await expect(product('Hammer')).toHaveCount(0);
  });

  await test.step('Add Hammer without clearing Pliers or ForgeFlex Tools', async () => {
    await afterFilterChange(page, () => hammer.check());
    await expect(product('Hammer')).toBeVisible();
    await expect(product('Combination Pliers')).toBeVisible();
    await expect(product('Claw Hammer')).toHaveCount(0);
  });

  await test.step('Add MightyCraft Hardware without clearing the other filters', async () => {
    await afterFilterChange(page, () => mightyCraft.check());
    await expect(product('Claw Hammer')).toBeVisible();
    await expect(product('Hammer')).toBeVisible();
    await expect(product('Combination Pliers')).toBeVisible();
  });

  await test.step('Clear Hammer and MightyCraft Hardware, then narrow the price range', async () => {
    await afterFilterChange(page, () => hammer.uncheck());
    await afterFilterChange(page, () => mightyCraft.uncheck());
    await afterFilterChange(page, () => dragHandle(page, minimum, 13));
    await expectRange(page, 13, 40);
    await expect(pliers).toBeChecked();
    await expect(forgeFlex).toBeChecked();
    await expect(names).toHaveText(['Combination Pliers']);
  });

  await test.step('Move the price range to 60–70 while keeping the category and brand', async () => {
    await afterFilterChange(page, () => dragHandle(page, maximum, 70));
    await afterFilterChange(page, () => dragHandle(page, minimum, 60));
    await expectRange(page, 60, 70);
    await expect(page.getByText('There are no products found.', { exact: true })).toBeVisible();
    await expect(names).toHaveCount(0);
  });
});
