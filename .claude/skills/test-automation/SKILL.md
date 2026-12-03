---
name: test-automation
description: Rules and template for turning approved manual test cases into one deterministic Playwright TypeScript spec - role-based locators, web-first assertions, expected results from the PRD, no waits or skips. Use for the automation stage.
---

# Test automation

## Why this stage exists
The smoke tester's results are an agent's report. An automated spec is a second, repeatable check: it runs the
same approved cases without a model, and `npm run validate` compares the two (C11). A disagreement is not hidden;
the defect analyst explains it (`automationNote`) or it stays a validation failure.

## Rules
1. **Scope.** Only ids in `APPROVAL.json` → `approvedCases` that have a PASS or FAIL manual result. A BLOCKED case is
   not automated. Test title: `TC-03 <case title>`.
2. **Expected values come from the test case**, never from what was observed. If the PRD says the counter shows 2,
   assert 2 even when the smoke tester saw 1.
3. **Locators.** Prefer `getByRole(role, { name })`, then `getByLabel`, then `getByTestId` (the site uses
   `data-test`, configured as the test id attribute). Take names from the snapshots in `tool-log.jsonl`. No CSS
   chains, no XPath, no `nth()` unless the snapshot shows no other way.
4. **Products by visible name.** Product ids change at every hourly reset; never put an id or a product URL in code.
   Open a product by clicking its name on the home page or the search results.
5. **Waiting.** Web-first assertions only (`await expect(locator).toHaveText(...)`). Never `waitForTimeout`, never
   fixed sleeps. Never `test.only`, `test.skip` or `test.fixme`.
6. **Host.** Use relative paths (`page.goto('/')`); the config sets the base URL. No other host, no API calls.
7. **Independent tests.** Each test starts from an empty guest cart in its own browser context (the default). No
   shared state between tests.
8. **Steps.** Wrap each manual step in `test.step('<step text>', ...)` so the trace reads like the test case.

## Template
```ts
import { test, expect } from '@playwright/test';

const PRODUCT = '<product name from the test case>';

test('TC-01 <case title>', async ({ page }) => {
  await test.step('Open the home page and choose the product by name', async () => {
    await page.goto('/');
    await page.getByTestId('product-name').filter({ hasText: PRODUCT }).first().click();
  });
  await test.step('Add to cart with quantity 1', async () => {
    await page.getByTestId('add-to-cart').click();
  });
  await test.step('Expected: confirmation message and counter 1 (FR-1, AC-01)', async () => {
    await expect(page.getByRole('<role from the snapshot>', { name: '<name from the snapshot>' })).toBeVisible();
    await expect(page.getByTestId('cart-quantity')).toHaveText('1');
  });
});
```
`product-name`, `add-to-cart` and `cart-quantity` are `data-test` ids used by the sibling playwright-test-framework
repository. Everything in `<...>` comes from this run's test case and snapshots.
