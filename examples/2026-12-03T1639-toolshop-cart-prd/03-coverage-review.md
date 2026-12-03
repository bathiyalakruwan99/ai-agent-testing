# Coverage review: toolshop-cart-prd (run 2026-12-03T1639)

Inputs: `prd/toolshop-cart-prd.md`, `01-requirements.json`, `test-cases.json`, `handover/toolshop-cart-prd.md`.

## Verdict
**needs-changes**: one high finding (RV-01). TC-08 cannot find the 7-day cart storage described in the handover (HG-05), so AC-18 would pass whatever the build does. I checked every requirement quote against the PRD and they all match. Each FR and NFR has at least one case, every handover gap has a case aimed at it, I found no duplicates, and no expected result comes from the handover.

## Findings
| ID | Type | Severity | Cases | Requirements | Detail |
|---|---|---|---|---|---|
| RV-01 | other | high | TC-08 | REQ-08 | Step 3 uses a new clean context with no stored data, so the cart is always empty and AC-18 passes even with 7-day storage (HG-05 / DH-8). No step backs the 'after closing the browser' observation. A step must keep browser storage, for example a new tab in the same context or a reopened persistent profile. |
| RV-02 | hallucinated-requirement | medium | TC-08 | REQ-08 | NFR-2 only says the cart is kept for the session. "Not kept beyond the session" (AC-18) is added. A returning cart should be reported against Q-06, not as a plain PRD failure. |
| RV-03 | missing-coverage | medium | TC-05 | REQ-04 | For repeated adds (AC-11), the FR-4 limit is tested only on the invalid side (60 + 60). Nothing checks that repeated adds can reach exactly 99 (for example 50 + 49). |
| RV-04 | missing-coverage | medium | TC-04, TC-05 | REQ-04 | FR-4 "however the units were added" includes a single add of more than 99 from the product page. No case covers it. |
| RV-05 | hallucinated-requirement | low | TC-06 | REQ-05 | FR-5 gives no timing. "Without a page reload" (AC-14) comes from Q-05, so a deviation should cite Q-05. |
| RV-06 | unsupported-expectation | low | TC-07 | REQ-06 | FR-6 says "in the cart", but the navigation cart link is graded too (Q-09). The reason given for a deviation should be FR-6, not that the handover is silent. |
| RV-07 | other | low | TC-04 | REQ-03, REQ-04 | Entering 0 tests the FR-3 lower bound but the case traces only to REQ-04. The expected result does not say how to grade it if 0 removes the row (OP-1). |

## Coverage matrix
| PRD section | requirements | cases |
|---|---|---|
| FR-1 | REQ-01 | TC-01, TC-05 |
| FR-2 | REQ-02 | TC-02 |
| FR-3 | REQ-03 | TC-03, TC-04 |
| FR-4 | REQ-04 | TC-04, TC-05 (single add over 99 and exact 99 by repeated add not covered: RV-03, RV-04) |
| FR-5 | REQ-05 | TC-06 |
| FR-6 | REQ-06 | TC-07 |
| NFR-1 | REQ-07 | TC-02 |
| NFR-2 | REQ-08 | TC-08 (AC-18 step cannot find HG-05: RV-01) |
| OP-1 | none (Q-01, Q-07) | TC-04 (recorded only) |
| OP-2 | none (Q-02) | TC-05 (stock message noted only) |
