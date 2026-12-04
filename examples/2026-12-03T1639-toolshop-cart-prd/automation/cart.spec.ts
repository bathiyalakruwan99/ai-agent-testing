import { test, expect, type Page } from '@playwright/test';

const PLIERS = 'Combination Pliers';
const HAMMER = 'Claw Hammer';
const ADDED = 'Product added to shopping cart.';
const QTY_1_TO_99 = /^(?:[1-9]|[1-9]\d)$/;

const money = (n: number) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseMoney = (s: string) => Math.round(parseFloat(s.replace(/[^0-9.]/g, '')) * 100) / 100;

async function openProduct(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('heading', { name, exact: true }).click();
  await expect(page.getByTestId('add-to-cart')).toBeVisible();
}

async function addToCart(page: Page, quantity: number) {
  await page.getByTestId('quantity').fill(String(quantity));
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByText(ADDED).first()).toBeVisible();
}

async function addProduct(page: Page, name: string, quantity: number) {
  await openProduct(page, name);
  await addToCart(page, quantity);
}

async function openCart(page: Page) {
  await page.getByRole('link', { name: 'cart' }).click();
  await expect(page.getByTestId('cart-total')).toBeVisible();
}

const row = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
const qtyField = (page: Page, name: string) =>
  page.getByRole('spinbutton', { name: `Quantity for ${name}` });

async function unitPrice(page: Page, name: string) {
  return parseMoney(await row(page, name).getByRole('cell').nth(2).innerText());
}

async function setQuantity(page: Page, name: string, quantity: number) {
  const field = qtyField(page, name);
  await field.fill(String(quantity));
  await field.press('Tab');
}

async function seedCart(page: Page, lines: Array<[string, number]>) {
  for (const [name, qty] of lines) {
    await addProduct(page, name, qty);
  }
  await openCart(page);
}

test('TC-01 Add two products with quantities 3 and 2; counter shows total units', async ({ page }) => {
  await test.step("Open the product page of 'Combination Pliers'.", async () => {
    await openProduct(page, PLIERS);
  });
  await test.step("Set the quantity to 3 and click 'Add to cart'. Read the confirmation message and the cart counter.", async () => {
    await addToCart(page, 3);
  });
  await test.step('Expected: confirmation message and counter 3 (AC-01, AC-02, AC-03)', async () => {
    await expect(page.getByText(ADDED).first()).toBeVisible();
    await expect(page.getByTestId('cart-quantity')).toHaveText('3');
  });
  await test.step("Go back to the home page and open the product page of 'Claw Hammer'.", async () => {
    await openProduct(page, HAMMER);
  });
  await test.step("Set the quantity to 2 and click 'Add to cart'. Read the confirmation message and the cart counter.", async () => {
    await addToCart(page, 2);
  });
  await test.step('Expected: confirmation message and counter 5, the sum of quantities (AC-02, AC-03)', async () => {
    await expect(page.getByText(ADDED).first()).toBeVisible();
    await expect(page.getByTestId('cart-quantity')).toHaveText('5');
  });
});

test('TC-02 Cart lists each product with unit price, quantity, line total and correct arithmetic and format', async ({ page }) => {
  await test.step('Precondition: cart holds Combination Pliers x3 and Claw Hammer x2', async () => {
    await seedCart(page, [[PLIERS, 3], [HAMMER, 2]]);
  });
  await test.step('Open the cart page and read each row', async () => {
    await expect(row(page, PLIERS)).toBeVisible();
    await expect(row(page, HAMMER)).toBeVisible();
  });
  await test.step('Expected: each row has quantity and line total = unit price x quantity (AC-04, AC-05)', async () => {
    let sum = 0;
    for (const [name, qty] of [[PLIERS, 3], [HAMMER, 2]] as Array<[string, number]>) {
      const cells = row(page, name).getByRole('cell');
      await expect(qtyField(page, name)).toHaveValue(String(qty));
      const price = await unitPrice(page, name);
      expect(price).toBeGreaterThan(0);
      const line = Math.round(price * qty * 100) / 100;
      sum += line;
      await expect(cells.nth(2)).toHaveText(/^\$[\d,]+\.\d{2}$/);
      await expect(cells.nth(3)).toHaveText(money(line));
    }
    await test.step('Expected: cart total is the sum of line totals, US dollars, two decimals (AC-06, AC-16)', async () => {
      await expect(page.getByTestId('cart-total')).toHaveText(money(Math.round(sum * 100) / 100));
    });
  });
});

test('TC-03 Change quantity in the cart to 1, 50 and 99; totals update', async ({ page }) => {
  await test.step('Precondition: cart holds Combination Pliers x3 and Claw Hammer x2', async () => {
    await seedCart(page, [[PLIERS, 3], [HAMMER, 2]]);
  });
  const pliersPrice = await unitPrice(page, PLIERS);
  const hammerLine = Math.round((await unitPrice(page, HAMMER)) * 2 * 100) / 100;

  for (const qty of [99, 1, 50]) {
    await test.step(`Set the quantity of 'Combination Pliers' to ${qty} and confirm the change`, async () => {
      await setQuantity(page, PLIERS, qty);
    });
    await test.step(`Expected: quantity ${qty} shown, line total and cart total updated (AC-07, AC-08, AC-09)`, async () => {
      const line = Math.round(pliersPrice * qty * 100) / 100;
      await expect(qtyField(page, PLIERS)).toHaveValue(String(qty));
      await expect(row(page, PLIERS).getByRole('cell').nth(3)).toHaveText(money(line));
      await expect(page.getByTestId('cart-total')).toHaveText(money(Math.round((line + hammerLine) * 100) / 100));
    });
  }
});

test('TC-04 Out-of-range quantities 0 and 100 never leave an invalid quantity in the cart', async ({ page }) => {
  await test.step('Precondition: cart holds Combination Pliers x5', async () => {
    await seedCart(page, [[PLIERS, 5]]);
  });

  for (const qty of [100, 0]) {
    await test.step(`Enter ${qty} as the quantity of 'Combination Pliers' and confirm`, async () => {
      await setQuantity(page, PLIERS, qty);
    });
    await test.step(`Expected: quantity stays within 1 to 99 after entering ${qty} (AC-10)`, async () => {
      await expect(qtyField(page, PLIERS)).toHaveValue(QTY_1_TO_99);
    });
  }

  await test.step('Reload the cart page and read the quantity again', async () => {
    await page.reload();
    await expect(page.getByTestId('cart-total')).toBeVisible();
  });
  await test.step('Expected: quantity within 1 to 99 after reload, totals consistent (AC-10)', async () => {
    const field = qtyField(page, PLIERS);
    await expect(field).toHaveValue(QTY_1_TO_99);
    const qty = Number(await field.inputValue());
    const line = Math.round((await unitPrice(page, PLIERS)) * qty * 100) / 100;
    await expect(row(page, PLIERS).getByRole('cell').nth(3)).toHaveText(money(line));
    await expect(page.getByTestId('cart-total')).toHaveText(money(line));
  });
});

test('TC-05 Add the same product twice (60 + 60) from the product page; line is capped at 99', async ({ page }) => {
  await test.step("Open the product page of 'Combination Pliers', set the quantity to 60 and click 'Add to cart'.", async () => {
    await openProduct(page, PLIERS);
    await addToCart(page, 60);
  });
  await test.step("On the same product page set the quantity to 60 again and click 'Add to cart'.", async () => {
    await addToCart(page, 60);
  });
  await test.step('Read the cart counter, then open the cart page', async () => {
    await openCart(page);
  });
  await test.step('Expected: line never shows more than 99 units; line total and counter consistent (AC-11)', async () => {
    const field = qtyField(page, PLIERS);
    await expect(field).toHaveValue(QTY_1_TO_99);
    const qty = Number(await field.inputValue());
    const line = Math.round((await unitPrice(page, PLIERS)) * qty * 100) / 100;
    await expect(row(page, PLIERS).getByRole('cell').nth(3)).toHaveText(money(line));
    await expect(page.getByTestId('cart-quantity')).toHaveText(String(qty));
  });
});

test('TC-06 Remove a product; row disappears and total updates without reload', async ({ page }) => {
  await test.step('Precondition: cart holds Combination Pliers x3 and Claw Hammer x2, cart page open', async () => {
    await seedCart(page, [[PLIERS, 3], [HAMMER, 2]]);
    await expect(row(page, HAMMER)).toBeVisible();
  });
  const remainingLine = Math.round((await unitPrice(page, PLIERS)) * 3 * 100) / 100;

  await test.step("Click the remove control of the 'Claw Hammer' row.", async () => {
    // The remove control has no accessible name or role in the snapshot (see TC-07), so it is located by its class inside the row.
    await row(page, HAMMER).locator('.btn-danger').click();
  });
  await test.step('Expected: row disappears and total equals the remaining line total without reload (AC-12, AC-13, AC-14)', async () => {
    await expect(row(page, HAMMER)).toHaveCount(0);
    await expect(row(page, PLIERS)).toBeVisible();
    await expect(page.getByTestId('cart-total')).toHaveText(money(remainingLine));
  });
  await test.step('Reload the cart page and read the cart total again', async () => {
    await page.reload();
    await expect(page.getByTestId('cart-total')).toHaveText(money(remainingLine));
    await expect(row(page, HAMMER)).toHaveCount(0);
  });
});

test('TC-07 Every interactive control on the cart page has an accessible name', async ({ page }) => {
  await test.step('Precondition: cart holds Combination Pliers x3 and Claw Hammer x2, cart page open', async () => {
    await seedCart(page, [[PLIERS, 3], [HAMMER, 2]]);
  });
  await test.step('Expected: navigation cart link, quantity fields and proceed buttons are named (AC-15)', async () => {
    await expect(page.getByRole('link', { name: 'cart' })).toBeVisible();
    await expect(qtyField(page, PLIERS)).toBeVisible();
    await expect(qtyField(page, HAMMER)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue Shopping' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Proceed to checkout' })).toBeVisible();
  });
  await test.step('Expected: each remove control has a non-empty accessible name (AC-15)', async () => {
    for (const name of [PLIERS, HAMMER]) {
      await expect(row(page, name).locator('.btn-danger')).toHaveAccessibleName(/\S/);
    }
  });
});
