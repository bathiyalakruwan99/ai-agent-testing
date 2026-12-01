---
name: smoke-testing
description: How to execute approved manual test cases in a real browser through Playwright MCP - order of work, reading the page, statuses, retries and stopping rules. Use for the smoke testing stage, together with evidence-collection.
---

# Smoke testing with Playwright MCP

## Before the first step
- Read `APPROVAL.json`. Run only the case ids in `approvedCases`, in id order. Not approved = not run.
- Check the clock (UTC). If it is between hh:57 and hh:05, stop and report: the demo resets its data on the hour.

## For each case
1. Start from the case's precondition. "Empty cart" = a fresh page load of the home page in this isolated browser
   with no products added in this case yet; if earlier cases left items, remove them first or note it.
2. Do each step. Before acting, take a `browser_snapshot` to find the element by its visible name or role.
3. After the step that proves the expected result, take a snapshot **and** a screenshot.
4. Decide the status:
   - `PASS`: every expected result observed;
   - `FAIL`: an expected result contradicted by what the page shows;
   - `BLOCKED`: the case could not be carried out (error page, missing element, product unavailable, tool error);
   - `NOT_RUN`: approved but skipped (say why).
5. Record it immediately in `results.json` (see evidence-collection).

## Tool choice
| Need | Tool |
|---|---|
| open a page | `browser_navigate` (only https://practicesoftwaretesting.com) |
| read the page, find elements | `browser_snapshot` |
| click a button/link | `browser_click` with the element ref from the snapshot |
| type into a field | `browser_type` (clear it first if needed: select all + type) |
| keys like Tab or Enter | `browser_press_key` |
| wait for a message | `browser_wait_for` (text) |
| visual proof | `browser_take_screenshot` |

## Stopping rules
- Retry a step at most once. Then mark the case `BLOCKED` and move on.
- A hook block is final. Report it, don't work around it.
- Never mark `PASS` because "it probably worked". No observed evidence = not `PASS`.
- Close the browser when done.
