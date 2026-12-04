# Defects: toolshop-cart-prd (run 2026-12-03T1639)

## DEF-01 Cart total not recalculated after quantity change in the cart (stays $65.41)
- Case: TC-03 (AC-09, FR-3) | Severity: high | Classification: product
- Steps: seed Pliers x3 + Claw Hammer x2; on the cart page set Pliers quantity to 99, 1, 50, confirming with Tab; read quantity, line total, cart total.
- Expected: cart total equals the sum of line totals after each change.
- Actual: quantities accepted, line totals correct, cart total stayed at $65.41 after every change (also after a 2 s wait); after a later reload it showed $1,423.81.
- Evidence: observed-text `cell "$1,400.85"`, `cell "$707.50"`, `cell "$65.41"`; screenshots evidence/TC-03-qty99.png, evidence/TC-03-qty50.png.
- Manual vs automated: the automated TC-03 passed. Its assertions auto-retry and may wait longer than the manual read, so the total may update late; the evidence does not prove this.
- Seen 1 time(s) in this run.

## DEF-02 99-unit cap not enforced on repeated add from the product page (60 + 60 = 120)
- Case: TC-05 (AC-11, FR-4) | Severity: high | Classification: product
- Steps: empty cart; on the Combination Pliers page add 60, then add 60 again; read the counter and the cart line.
- Expected: a line never shows more than 99 units.
- Actual: counter 120, line quantity 120, line total $1,698.00, only the "Product added to shopping cart." alert.
- Handover: the build matches developer note DH-4 (HG-02, no limit check on repeated add), not the PRD. This remains a product deviation from FR-4 / AC-11. The automated run also failed.
- Evidence: observed-text `spinbutton "Quantity for Combination Pliers" [ref=f10e218]: "120"`, `cell "$1,698.00"`; screenshot evidence/TC-05-cart-120.png.
- Seen 1 time(s) in this run.

## DEF-03 Cart remove controls have no accessible name or role
- Case: TC-07 (AC-15, FR-6) | Severity: medium | Classification: product
- Steps: seed Pliers x3 + Claw Hammer x2; open the cart page; read the accessibility snapshot; check every control.
- Expected: every interactive control has a non-empty accessible name.
- Actual: the two remove controls are unnamed generic elements; the other controls are named. The handover (HG-06) does not address accessibility. The automated run also failed.
- Evidence: observed-text `generic [ref=f3e234] [cursor=pointer]`, `generic [ref=f3e247] [cursor=pointer]`; screenshot evidence/TC-07-cart-controls.png.
- Seen 1 time(s) in this run.

## Blocked cases
None. TC-08 has no result in results.json (not executed); it is not BLOCKED or FAIL, so no defect is raised.

## Observations (not defects)
- TC-04 passed, but the HTTP 500 on carts/.../product/quantity and the console error "Cannot read properties of null (reading cart_items)" occurred during a reload; this looks like a transient environment fault and is recorded only as an observation.
