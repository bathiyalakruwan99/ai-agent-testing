# Requirement analysis: toolshop-cart-prd

## Summary
The PRD (v0.3, fictional) defines six functional requirements and two observable non-functional notes for the guest
cart. They are broken into 8 requirements and 18 acceptance criteria, 9 clarification questions and 5 test areas.
The developer handover differs from the PRD in four places, decides one open point and is silent on accessibility.
Requirements follow the PRD only.

## Requirements and acceptance criteria
| REQ | PRD | AC | Acceptance criterion | Testable |
|---|---|---|---|---|
| REQ-01 | FR-1 | AC-01 | Shopper can select a quantity and add the product on a product page | yes |
| REQ-01 | FR-1 | AC-02 | A confirmation message appears after adding | yes |
| REQ-01 | FR-1 | AC-03 | Navigation counter shows total units in the cart (not distinct products) | yes |
| REQ-02 | FR-2 | AC-04 | Cart lists every product with unit price, quantity, line total | yes |
| REQ-02 | FR-2 | AC-05 | Line total = unit price × quantity | yes |
| REQ-02 | FR-2 | AC-06 | Cart total = sum of line totals | yes |
| REQ-03 | FR-3 | AC-07 | Quantity can be set to 1, 99 and values between | yes |
| REQ-03 | FR-3 | AC-08 | Line total updates after a change | yes |
| REQ-03 | FR-3 | AC-09 | Cart total updates after a change | yes |
| REQ-04 | FR-4 | AC-10 | Line never exceeds 99 when changed in the cart | yes |
| REQ-04 | FR-4 | AC-11 | Line never exceeds 99 when the same product is added again | yes |
| REQ-05 | FR-5 | AC-12 | Shopper can remove a product | yes |
| REQ-05 | FR-5 | AC-13 | Removed row disappears | yes |
| REQ-05 | FR-5 | AC-14 | Cart total updates after removal without reload | partly |
| REQ-06 | FR-6 | AC-15 | Every interactive cart control has a non-empty accessible name | yes |
| REQ-07 | NFR-1 | AC-16 | Totals in US dollars with exactly two decimals | yes |
| REQ-08 | NFR-2 | AC-17 | Cart persists across navigation and reload in the session | yes |
| REQ-08 | NFR-2 | AC-18 | Cart is not kept beyond the browser session | partly |

## Clarification questions
| Q | About | Question | Testing assumption |
|---|---|---|---|
| Q-01 | OP-1 | What is shown for an out-of-range quantity? | Not pass/fail; only check quantity stays 1 to 99 and totals consistent |
| Q-02 | OP-2 | Which products are low stock, and how does it interact with the cap? | Out of scope; use ordinary products |
| Q-03 | FR-1 | Counter: total units or distinct products? | Total units (PRD) |
| Q-04 | FR-4 | Is the cap enforced on repeated add? | Yes, per PRD |
| Q-05 | FR-5 | Must total update immediately on removal? | Yes, without reload |
| Q-06 | NFR-2 | What is a browser session exactly? | Persists across navigation/reload; after browser close is an observation |
| Q-07 | FR-3 | Are 0, negatives, decimals, text, 100 covered by FR-3 or OP-1? | OP-1 inputs; check invariant only |
| Q-08 | FR-2 | How are fractional cents rounded? | Totals match arithmetic rounded to two decimals |
| Q-09 | FR-6 | Which controls count as interactive? | All focusable controls in the cart content plus nav cart link |

## Test areas
| TA | Area | Requirements | Risk | Reason |
|---|---|---|---|---|
| TA-01 | Add to cart and cart counter | REQ-01 | high | Handover counts distinct products, PRD says total units |
| TA-02 | Cart contents and money format | REQ-02, REQ-07 | medium | Arithmetic and format errors hurt goal G1 |
| TA-03 | Quantity change and 99-unit limit | REQ-03, REQ-04 | high | Cap not enforced on repeated add per handover; OP-1 open |
| TA-04 | Remove from cart | REQ-05 | high | Handover admits stale total until reload |
| TA-05 | Accessibility and cart persistence | REQ-06, REQ-08 | medium | Handover silent on accessibility; 7 days vs session |

## Developer handover gaps
| HG id | kind | PRD | handover | note |
|---|---|---|---|---|
| HG-01 | differs | FR-1 | DH-1 | Counter shows distinct products, PRD says total units |
| HG-02 | differs | FR-4 | DH-4 | Cap skipped on repeated add from product page |
| HG-03 | differs | FR-5 | DH-5 | Total updates only on next page load |
| HG-04 | extra | OP-1 | DH-6 | Handover silently resets out-of-range values to last valid value (see Q-01) |
| HG-05 | differs | NFR-2 | DH-8 | Cart kept 7 days instead of the browser session |
| HG-06 | missing | FR-6 | none | Accessible names not addressed |

## Risks
- The handover openly admits two known limitations (HG-02, HG-03); the matching ACs are expected to fail. They are
  recorded as deviations from the PRD only if evidence confirms it.
- The counter, 7-day storage and out-of-range handling are not listed as known limitations, so they need careful checks.
- NFR-2 (session vs 7 days) is hard to observe fully through the UI (AC-18 is partial).
- Demo data resets hourly around minute 00 UTC; avoid hh:57 to hh:05. Instability just after a reset has caused
  failures in earlier runs (memory/environment.md); a cart test could fail for that reason alone.
- Cloudflare challenges GitHub-hosted runners, so browser runs happen locally.
- Product ids change at each reset; identify products by visible name.

Handoff: 01-requirements.json ready for test design.
