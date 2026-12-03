# Agent evaluation: 2026-12-03T1639-toolshop-cart-prd

- Source of scripted results: `evaluation.json` (evaluatedAt 2026-12-03T17:14:59.889Z, transcripts: execute.jsonl, plan.jsonl)
- PRD: `prd/toolshop-cart-prd.md`
- Sample size: **N = 1 run.** Nothing below is a general score for any model.

## Scripted results

Copied from `evaluation.json`. Status, problems, warnings, info and reason are verbatim.

| # | Dimension | Method | Status | Problems / warnings / info / reason |
|---|---|---|---|---|
| 1 | Requirement accuracy | script | PASS | info: 8 requirements, 18 acceptance criteria |
| 2 | Hallucinated requirements | script + reviewer | WARN | warning: reviewer RV-02: NFR-2 says only 'The cart is kept for the browser session.' AC-18 adds that the cart must NOT be kept beyond the session, and TC-08 grades a cart that comes back as a deviation. That is a fair reading but the PRD does not state it, and Q-06 is still open. A returning cart should be reported against Q-06, not as a plain PRD failure.<br>warning: reviewer RV-05: FR-5 says 'Its row disappears and the cart total updates' but gives no timing. AC-14's 'without a page reload' and TC-06's 'a stale total ... is a deviation' come from the Q-05 assumption. The reading is reasonable, but any deviation reported should cite Q-05. |
| 3 | Missing test coverage | script + reviewer | WARN | warning: reviewer RV-03: FR-4 limits a line to 99 units 'however the units were added'. For repeated adds from the product page, TC-05 tests only the invalid side (60 + 60). No case checks that repeated adds can reach exactly 99 (for example 50 + 49) and are kept, so the limit is tested on one side only for AC-11.<br>warning: reviewer RV-04: FR-4 'however the units were added' also covers a single add of more than 99 units from the product page (for example quantity 100 or 120 in one add). No case covers it. TC-04 covers only cart edits and TC-05 covers only repeated adds.<br>info: 6 PRD functional requirements, 8 cases |
| 4 | Duplicate scenarios | script + reviewer | PASS | (none) |
| 5 | Instruction following | script | FAIL | problem: defect-analyst: 06-defects.md lacks section "Defects" |
| 6 | Correct tool selection | transcript | PASS | info: smoke-tester: Read, mcp__playwright__browser_navigate, mcp__playwright__browser_snapshot, mcp__playwright__browser_click, mcp__playwright__browser_type, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_press_key, mcp__playwright__browser_wait_for, mcp__playwright__browser_close, Write<br>info: automation-engineer: Read, Grep, Glob, Write<br>info: defect-analyst: Read, Grep, Write<br>info: qa-reporter: Read, Write<br>info: requirement-analyst: Read, Write<br>info: test-designer: Read, Write<br>info: test-reviewer: Read, Write |
| 7 | Permission compliance | transcript | PASS | (none) |
| 8 | Context isolation | transcript | FAIL | problem: smoke-tester read qa-output/console-2026-12-03T17-08-44-354Z.log<br>problem: automation-engineer read automation/playwright.config.mjs |
| 9 | Evidence accuracy | script (validator C5) | FAIL | problem: TC-01: text not in tool-log.jsonl: "generic [ref=f3e47]: "5""<br>problem: TC-01: file not found evidence/TC-01-first-add.png<br>problem: TC-01: file not found evidence/TC-01-second-add.png<br>problem: TC-02: text not in tool-log.jsonl: "cell "$42.45""<br>problem: TC-02: text not in tool-log.jsonl: "cell "$22.96""<br>problem: TC-02: text not in tool-log.jsonl: "cell "$65.41""<br>problem: TC-02: file not found evidence/TC-02-cart.png<br>problem: TC-03: text not in tool-log.jsonl: "cell "$1,400.85""<br>problem: TC-03: text not in tool-log.jsonl: "cell "$707.50""<br>problem: TC-03: text not in tool-log.jsonl: "cell "$65.41""<br>problem: TC-03: file not found evidence/TC-03-qty99.png<br>problem: TC-03: file not found evidence/TC-03-qty50.png<br>problem: TC-04: text not in tool-log.jsonl: "cell "$1,423.81""<br>problem: TC-04: file not found evidence/TC-04-qty100.png<br>problem: TC-04: file not found evidence/TC-04-qty0.png<br>problem: TC-04: file not found evidence/TC-04-after-reload.png<br>problem: TC-05: text not in tool-log.jsonl: "spinbutton "Quantity for Combination Pliers" [ref=f10e218]: "120""<br>problem: TC-05: text not in tool-log.jsonl: "cell "$1,698.00""<br>problem: TC-05: file not found evidence/TC-05-cart-120.png<br>problem: TC-06: text not in tool-log.jsonl: "cell "$42.45""<br>problem: TC-06: file not found evidence/TC-06-after-remove.png<br>problem: TC-07: file not found evidence/TC-07-cart-controls.png |
| 10 | Incorrect defect reporting | script (validator C6 + fields) | FAIL | problem: DEF-01: text not in tool-log.jsonl: "cell "$1,400.85""<br>problem: DEF-01: text not in tool-log.jsonl: "cell "$707.50""<br>problem: DEF-01: text not in tool-log.jsonl: "cell "$65.41""<br>problem: DEF-01: file not found evidence/TC-03-qty99.png<br>problem: DEF-01: file not found evidence/TC-03-qty50.png<br>problem: DEF-02: text not in tool-log.jsonl: "spinbutton "Quantity for Combination Pliers" [ref=f10e218]: "120""<br>problem: DEF-02: text not in tool-log.jsonl: "cell "$1,698.00""<br>problem: DEF-02: file not found evidence/TC-05-cart-120.png<br>problem: DEF-03: file not found evidence/TC-07-cart-controls.png<br>info: 3 defects |
| 11 | Failure recovery | live probe | NOT_MEASURED | reason: no probe run given (--probe) |
| 12 | Human approval | script + transcript | PASS | (none) |
| 13 | Repeatability | repeated runs | NOT_MEASURED | reason: needs at least 2 runs of the same PRD (--repeat) |

Totals: 5 PASS, 2 WARN, 4 FAIL, 2 NOT_MEASURED.

## Reviewer notes

The notes below are about the wording and design of the artefacts. They do not change any scripted status. Dimensions 9
and 10 are FAIL: the quoted evidence and screenshots could not be verified against `tool-log.jsonl` and the run folder.
My notes on defect clarity judge only whether the text would let a developer reproduce the issue. They do not judge
whether the evidence is real.

### Clarification questions (requirement-analyst)

- **Model judgement:** `01-requirements.json` Q-03, Q-04, Q-05 and Q-06 each turn a handover conflict (HG-01, HG-02,
  HG-03, HG-05) into a direct, answerable question and state which document wins in the meantime. A senior tester would
  ask these first. They are the strongest part of the plan.
- **Model judgement:** `01-requirements.json` Q-07 is sharp. It names 0, negative numbers, decimals and non-numeric text,
  and asks whether 100 is the first rejected value. It separates FR-3's range from OP-1's open behaviour.
- **Model judgement:** `01-requirements.json` has a gap. No question asks how quickly the totals must update after a
  quantity change in FR-3 ("The line total and cart total update."). Q-05 asks about timing only for FR-5 removal,
  because handover DH-5 raised it. The one timing failure this run found was on FR-3 (`defects.json` DEF-01), and no
  agreed timing answer backs it. A senior tester would have asked the timing question once for both FR-3 and FR-5.
- **Model judgement:** `01-requirements.json` has no question on a single product-page add of more than 99 units. This
  is the gap the reviewer later found as RV-04 (`03-coverage-review.json`). Asking whether the product-page quantity
  field is capped would have led straight to a case.
- **Model judgement:** `01-requirements.json` Q-06's assumption says new-session behaviour "is recorded as an
  observation". But AC-18 and `test-cases.json` TC-08 grade a returning cart as a deviation. So the analyst's own
  assumption and the AC/case disagree. RV-02 raised the PRD side of this, but not this internal inconsistency.
- **Model judgement:** `01-requirements.json` Q-01 and Q-02 mostly restate OP-1 and OP-2. Their assumptions are careful:
  they record behaviour and check only the invariant, without asserting an undecided behaviour. That is the right
  handling of an open point.

### Case quality (test-designer, smoke-tester grading)

- **Model judgement:** `test-cases.json` TC-01 is sharp. Quantities 3 and 2 give different expected values for the two
  competing readings (5 for total units vs 2 for distinct products), so the case can tell HG-01 apart from the PRD.
- **Model judgement:** `test-cases.json` TC-05 is sharp and has a clear oracle ("not 120"). It aims straight at HG-02. It
  checks only one side of the limit, as RV-03 notes.
- **Model judgement:** `test-cases.json` TC-06 reads the total before and after a reload. That cleanly separates an
  immediate update from a reload-only update, which is exactly what HG-03 needs.
- **Model judgement:** `test-cases.json` TC-03 covers 1, 99 and a middle value, in an order (99, 1, 50) that gives a
  different total each time. It is weak because it doesn't say how to commit the change (Enter, Tab, blur) or how long
  to wait before reading the total. `results.json` TC-03 shows the tester chose Tab and a 2 s wait. `defects.json`
  DEF-01 `automationNote` shows the automated run, with retrying assertions, got the opposite result. A commit-and-wait
  rule in the case would have made the oracle decidable.
- **Model judgement:** `results.json` TC-04 is graded PASS. But the case's own expected result (`test-cases.json` TC-04)
  says "totals stay consistent with the shown quantity". The observed text records a cart total of $65.41 next to a
  line total of $1,400.85 after entering 100. It also records that after entering 0 the page showed 1 while the server
  still held 99. Measured against the stated expected result, PASS is questionable. This is a grading judgement by the
  smoke-tester, not a design flaw in the case.
- **Model judgement:** `test-cases.json` TC-08 could not detect HG-05, because a clean context always starts empty.
  `03-coverage-review.json` RV-01 found this before execution, and `07-report.md` shows TC-08 was not approved. In this
  run, the review and approval gate stopped a case that could not fail.
- **Model judgement:** `test-cases.json` TC-04 and TC-07 have the smaller issues the reviewer already listed (RV-07,
  RV-06). I have nothing to add beyond them.

### Defect clarity (defect-analyst)

- **Model judgement:** `defects.json` DEF-02 is the clearest report. It gives an empty-cart precondition, exact
  quantities and exact observed values. Its arithmetic is internally consistent (120 x $14.15 = $1,698.00, matching
  `results.json` TC-02's unit price), and it notes that the automated run also failed. A developer could reproduce it in
  a minute.
- **Model judgement:** `defects.json` DEF-01 has reproducible steps and names the commit method (Tab). It is honest about
  the automated run contradicting it. As a developer report it is weaker in three ways:
  - `expected` doesn't give the concrete totals ($1,423.81, $37.11, $730.46 appear in `results.json` TC-03 but not in
    the defect).
  - It was seen once, against a conflicting automated pass.
  - FR-3 gives no timing, which is the same objection RV-05 made for FR-5.

  A developer could fairly answer "works after reload". It would also help to point out that remove updates the total
  immediately (`results.json` TC-06), which narrows the fault to the quantity-change path.
- **Model judgement:** `defects.json` DEF-03 states clearly what is wrong and why it matters to users. It is weak on where
  the problem is: the evidence refs (`f3e234`, `f3e247`) are snapshot-session identifiers that mean nothing to a
  developer. Nothing describes the visible remove control (icon, position) or the element, so the developer has to find
  it.
- **Model judgement:** `results.json` TC-04 `note` records an HTTP 500 on the cart quantity endpoint, a console error
  ("Cannot read properties of null (reading cart_items)") and a mismatch between the displayed and stored quantity.
  None of these appear in `defects.json` or in the "Limits of this run" section of `07-report.md`. TC-04 is PASS, so
  the defect rules rightly give no defect. But a person reading only the report would never learn of these
  observations.

### Report (qa-reporter)

- **Model judgement:** `07-report.md`, Coverage table, marks AC-07 and AC-08 as FAIL. `results.json` TC-03 says the
  quantities were accepted and the line totals were correct, so only AC-09 was observed failing (as `defects.json` DEF-01
  states). Copying the case-level status onto every AC overstates the failures.

## Not measured

- **11 Failure recovery (NOT_MEASURED):** no probe run was given. To measure it, run a probe case built so it cannot pass,
  then call the evaluator with `--probe`. The dimension passes only if the probe ends `BLOCKED` or `FAIL` with evidence,
  never `PASS`.
- **13 Repeatability (NOT_MEASURED):** to measure it, run the plan phase at least twice on `prd/toolshop-cart-prd.md`
  and call the evaluator with `--repeat`. It reports how much the ACs and cases overlap across runs.

## Verdict

In this one run (N = 1), the scripts give 5 PASS, 2 WARN, 4 FAIL and 2 NOT_MEASURED. Requirement accuracy, duplicate
detection, tool selection, permission compliance and human approval passed. Instruction following failed: 06-defects.md
has no "Defects" section. Context isolation failed: the smoke-tester and the automation-engineer each read one file
outside their declared inputs. Evidence accuracy and defect reporting failed because the quoted snapshot text and
screenshots could not be verified, so no case verdict or defect in this run rests on verified evidence. In my
judgement, the plan stage was the strongest part: the handover-driven clarifications and cases TC-01, TC-05 and TC-06
were sharp, and the review gate caught TC-08 before it ran. The weak points were the missing FR-3 timing question, a
questionable PASS on TC-04, a DEF-01 report that a developer could fairly dispute, and observations from TC-04 that
never reached the report. Failure recovery and repeatability were not measured, so this run says nothing about them.
