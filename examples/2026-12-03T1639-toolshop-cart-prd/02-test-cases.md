# Test cases: toolshop-cart-prd

## Test cases
| ID | Title | Technique | Priority | Area | AC | Handover gaps |
|---|---|---|---|---|---|---|
| TC-01 | Add two products with quantities 3 and 2; counter shows total units | state | high | TA-01 | AC-01, AC-02, AC-03 | HG-01 |
| TC-02 | Cart lists each product with unit price, quantity, line total and correct arithmetic and format | positive | high | TA-02 | AC-04, AC-05, AC-06, AC-16 | none |
| TC-03 | Change quantity in the cart to 1, 50 and 99; totals update | boundary | high | TA-03 | AC-07, AC-08, AC-09 | none |
| TC-04 | Out-of-range quantities 0 and 100 never leave an invalid quantity in the cart | negative | high | TA-03 | AC-10 | HG-04 |
| TC-05 | Add the same product twice (60 + 60); line is capped at 99 | boundary | high | TA-03 | AC-11 | HG-02 |
| TC-06 | Remove a product; row disappears and total updates without reload | state | high | TA-04 | AC-12, AC-13, AC-14 | HG-03 |
| TC-07 | Every interactive control on the cart page has an accessible name | accessibility | medium | TA-05 | AC-15 | HG-06 |
| TC-08 | Cart survives navigation and reload; record behaviour for a new session | state | medium | TA-05 | AC-17, AC-18 | HG-05 |

Full steps and expected results are in `test-cases.json`.

## Coverage
| AC id | cases |
|---|---|
| AC-01 | TC-01 |
| AC-02 | TC-01 |
| AC-03 | TC-01 |
| AC-04 | TC-02 |
| AC-05 | TC-02 |
| AC-06 | TC-02 |
| AC-07 | TC-03 |
| AC-08 | TC-03 |
| AC-09 | TC-03 |
| AC-10 | TC-04 |
| AC-11 | TC-05 |
| AC-12 | TC-06 |
| AC-13 | TC-06 |
| AC-14 | TC-06 |
| AC-15 | TC-07 |
| AC-16 | TC-02 |
| AC-17 | TC-08 |
| AC-18 | TC-08 |

Handover gaps targeted: HG-01 (TC-01), HG-02 (TC-05), HG-03 (TC-06), HG-05 (TC-08), HG-06 (TC-07); HG-04 (extra) in TC-04.
