## Run

- Run id: 2026-12-03T1639-toolshop-cart-prd
- PRD: prd/toolshop-cart-prd.md
- Date: 2026-12-03 (run started 2026-12-03T16:39:33.512Z)
- Approved by: Bathiya Lakruwan, at 2026-12-03T16:43:45.442Z (decision: approved)
- Review verdict the approver saw: needs-changes

## Result summary

| Status | Count |
|---|---|
| PASS | 4 |
| FAIL | 3 |
| BLOCKED | 0 |
| NOT_RUN | 0 |

Counted from results.json, which holds 7 cases (TC-01 to TC-07). TC-08 is not in results.json because it was not approved; see "Not approved or not run".

## Coverage

| AC id | cases | result |
|---|---|---|
| AC-01 | TC-01 | PASS |
| AC-02 | TC-01 | PASS |
| AC-03 | TC-01 | PASS |
| AC-04 | TC-02 | PASS |
| AC-05 | TC-02 | PASS |
| AC-06 | TC-02 | PASS |
| AC-07 | TC-03 | FAIL |
| AC-08 | TC-03 | FAIL |
| AC-09 | TC-03 | FAIL |
| AC-10 | TC-04 | PASS |
| AC-11 | TC-05 | FAIL |
| AC-12 | TC-06 | PASS |
| AC-13 | TC-06 | PASS |
| AC-14 | TC-06 | PASS |
| AC-15 | TC-07 | FAIL |
| AC-16 | TC-02 | PASS |
| AC-17 | TC-08 | not run |
| AC-18 | TC-08 | not run |

## Test results

| Case | Title | Status | Observed |
|---|---|---|---|
| TC-01 | Add two products with quantities 3 and 2; counter shows total units | PASS | Combination Pliers x3 showed the alert "Product added to shopping cart." and counter 3; Claw Hammer x2 showed the same alert and counter 5 (sum of units, not 2 products). |
| TC-02 | Cart lists each product with unit price, quantity, line total and correct arithmetic and format | PASS | Pliers $14.15 x3 = $42.45 and Claw Hammer $11.48 x2 = $22.96; 42.45 + 22.96 = $65.41 matches the cart total; all amounts in $ with two decimals. |
| TC-03 | Change quantity in the cart to 1, 50 and 99; totals update | FAIL | Quantities 99, 1 and 50 were accepted with correct line totals, but the cart total stayed at $65.41 after each change (expected $1,423.81, $37.11, $730.46). The automated run passed; the manual read showed the stale total. |
| TC-04 | Out-of-range quantities 0 and 100 never leave an invalid quantity in the cart | PASS | Entering 100 showed the alert "You can order at most 99 of this product." and kept 99; entering 0 showed 1, but after reload the line held 99 with total $1,423.81. |
| TC-05 | Add the same product twice (60 + 60) from the product page; line is capped at 99 | FAIL | Adding 60 and 60 Combination Pliers gave counter 120 and a cart line of quantity 120 with line total $1,698.00; no stock message appeared. |
| TC-06 | Remove a product; row disappears and total updates without reload | PASS | Removing Claw Hammer removed its row and the total changed from $65.41 to $42.45 without reload; still $42.45 after reload. |
| TC-07 | Every interactive control on the cart page has an accessible name | FAIL | Quantity fields, Continue Shopping, Proceed to checkout and the nav link "cart" are named; the two remove controls are unnamed generic elements. |

## Defects

| Defect | Severity | Classification | Case | Title |
|---|---|---|---|---|
| DEF-01 | high | product | TC-03 | Cart total not recalculated after quantity change in the cart (stays $65.41) |
| DEF-02 | high | product | TC-05 | 99-unit cap not enforced when the same product is added again from the product page (60 + 60 = 120) |
| DEF-03 | medium | product | TC-07 | Cart remove controls have no accessible name or role |

## Not approved or not run

- Not approved: TC-08. Approval note: reviewer RV-01, a new browser context always shows an empty cart. TC-08 has no row in results.json and is not counted as NOT_RUN.
- NOT_RUN cases in results.json: none.

## Limits of this run

- One run, one browser, public demo data that resets hourly. Results describe this run only.
