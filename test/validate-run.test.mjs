// Run-integrity checks (C1-C11) on a SYNTHETIC run. Proves the checks work; says nothing about any model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readJson, readText, validateRun } from '../scripts/validate-run.mjs';
import { buildRun } from './fixtures/build-run.mjs';

const failed = ({ dir, run }) => validateRun(run, dir).checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
const problemsOf = ({ dir, run }, id) => validateRun(run, dir).checks.find((c) => c.id === id).problems;

test('a consistent run passes every check', () => {
  const fixture = buildRun();
  assert.deepEqual(failed(fixture), []);
  assert.deepEqual(problemsOf(fixture, 'C9'), []);
  assert.deepEqual(problemsOf(fixture, 'C10'), []);
  assert.deepEqual(problemsOf(fixture, 'C11'), []);
});

test('C1 a missing stage output fails early', () => {
  const fixture = buildRun();
  rmSync(join(fixture.run, 'defects.json'));
  assert.deepEqual(failed(fixture), ['C1']);
});

test('C2 an uncovered or invented acceptance criterion fails', () => {
  const fixture = buildRun();
  fixture.json('test-cases.json', { cases: [{ id: 'TC-01', acceptanceCriteria: ['AC-01', 'AC-09'] }, { id: 'TC-02', acceptanceCriteria: [] }] });
  assert.deepEqual(problemsOf(fixture, 'C2'), ['AC-02 has no test case', 'AC-09 is not in 01-requirements.json']);
});

test('C3 browser activity before approval fails', () => {
  const fixture = buildRun();
  fixture.json('APPROVAL.json', { decision: 'approved', approvedAt: '2026-01-01T11:00:00Z', approvedCases: ['TC-01', 'TC-02'] });
  assert.deepEqual(failed(fixture), ['C3']);
});

test('C4 running an unapproved case fails', () => {
  const fixture = buildRun();
  fixture.json('APPROVAL.json', { decision: 'approved', approvedAt: '2026-01-01T10:00:00Z', approvedCases: ['TC-01'] });
  assert.deepEqual(failed(fixture), ['C4']);
});

test('C5 a quote that is not in the raw tool log, or a missing file, fails', () => {
  const fixture = buildRun();
  fixture.json('results.json', { cases: [
    { id: 'TC-01', status: 'PASS', evidence: [{ type: 'observed-text', text: 'Item saved successfully' }] },
    { id: 'TC-02', status: 'FAIL', evidence: [{ type: 'screenshot', file: 'evidence/missing.png' }] },
  ] });
  assert.equal(problemsOf(fixture, 'C5').length, 2);
});

test('C6 a failed case without a defect, or a defect on a passing case, fails', () => {
  const fixture = buildRun();
  fixture.json('defects.json', { defects: [{ id: 'DEF-01', case: 'TC-01', evidence: [{ type: 'observed-text', text: 'Total $10.00' }] }] });
  assert.deepEqual(problemsOf(fixture, 'C6'), ['DEF-01 points at TC-01, which did not fail', 'TC-02 failed but has no defect entry']);
});

test('C7 a report that skips or invents ids fails', () => {
  const fixture = buildRun();
  fixture.text('07-report.md', 'TC-01 PASS, DEF-01, DEF-07');
  assert.deepEqual(problemsOf(fixture, 'C7'), ['report does not mention TC-02', 'report mentions unknown DEF-07']);
});

test('C8 navigation to another host fails', () => {
  const fixture = buildRun();
  writeFileSync(join(fixture.run, 'tool-log.jsonl'), JSON.stringify({
    at: '2026-01-01T10:05:00Z', tool: 'mcp__playwright__browser_navigate', input: { url: 'https://example.com' }, response: 'Product added to shopping cart. Total $10.00',
  }));
  assert.deepEqual(failed(fixture), ['C8']);
});

test('C9 a consistent handover run passes every check', () => {
  const fixture = buildRun({ withHandover: true });
  assert.deepEqual(failed(fixture), []);
  assert.deepEqual(problemsOf(fixture, 'C9'), []);
});

const handoverFailures = [
  ['an unreadable handover', ({ dir }) => rmSync(join(dir, 'handover/test-prd.md')), 'handover file unreadable'],
  ['missing handoverGaps', (_, reqs) => { delete reqs.handoverGaps; }, 'handoverGaps missing'],
  ['non-array handoverGaps', (_, reqs) => { reqs.handoverGaps = {}; }, 'handoverGaps missing'],
  ['a duplicate gap id', (_, reqs) => { reqs.handoverGaps.push(reqs.handoverGaps[0]); }, 'duplicate gap id: HG-01'],
  ['an unknown kind', (_, reqs) => { reqs.handoverGaps[0].kind = 'changed'; }, 'HG-01: unknown kind "changed"'],
  ['an unknown prdRef', (_, reqs) => { reqs.handoverGaps[0].prdRef = 'FR-9'; }, 'HG-01: prdRef "FR-9" not found in the PRD'],
  ['a plain-text prdRef', ({ dir }) => {
    const prd = join(dir, 'prd/test-prd.md');
    writeFileSync(prd, readText(prd).replace('**FR-1 Add.**', 'FR-1 Add.'));
  }, 'HG-01: prdRef "FR-1" not found in the PRD'],
  ['an unknown handoverRef', (_, reqs) => { reqs.handoverGaps[2].handoverRef = 'DH-9'; }, 'HG-03: handoverRef "DH-9" not found in the handover'],
  ['a quote absent from the handover', (_, reqs) => { reqs.handoverGaps[0].quote = 'A confirmation appears.'; }, 'HG-01: quote not found in the handover'],
  ['a missing gap with a quote', (_, reqs) => { reqs.handoverGaps[1].quote = 'The cart opens automatically.'; }, 'HG-02: missing gaps require null handoverRef and quote'],
  ['a missing gap with a handoverRef', (_, reqs) => { reqs.handoverGaps[1].handoverRef = 'DH-1'; }, 'HG-02: missing gaps require null handoverRef and quote'],
  ['an untested differs gap', (_, reqs, cases) => { delete cases.cases[0].handoverGaps; }, 'HG-01: no test case cites this gap'],
  ['an untested missing gap', (_, reqs, cases) => { delete cases.cases[1].handoverGaps; }, 'HG-02: no test case cites this gap'],
  ['a case citing an unknown gap', (_, reqs, cases) => { cases.cases[0].handoverGaps.push('HG-99'); }, 'TC-01 cites unknown gap HG-99'],
];

for (const [name, mutate, problem] of handoverFailures) {
  test(`C9 rejects ${name}`, () => {
    const fixture = buildRun({ withHandover: true });
    const reqs = readJson(join(fixture.run, '01-requirements.json'));
    const cases = readJson(join(fixture.run, 'test-cases.json'));
    mutate(fixture, reqs, cases);
    fixture.json('01-requirements.json', reqs);
    fixture.json('test-cases.json', cases);
    assert.deepEqual(failed(fixture), ['C9']);
    assert.deepEqual(problemsOf(fixture, 'C9'), [problem]);
  });
}

function automationRun(t) {
  const fixture = buildRun({ withAutomation: true });
  t.after(() => rmSync(fixture.dir, { recursive: true, force: true }));
  return fixture;
}

test('C10 and C11 accept matching automation on an allowed host', (t) => {
  const fixture = automationRun(t);
  assert.deepEqual(failed(fixture), []);
});

test('C10 requires readable results when a spec exists', (t) => {
  const fixture = automationRun(t);
  rmSync(join(fixture.run, 'automation-results.json'));
  assert.deepEqual(failed(fixture), ['C10']);
  assert.match(problemsOf(fixture, 'C10')[0], /missing or unreadable: automation-results\.json/);
  fixture.json('automation-results.json', { tests: {} });
  assert.deepEqual(failed(fixture), ['C10']);
});

test('C10 requires approved case IDs and coverage of manual PASS and FAIL', (t) => {
  const fixture = automationRun(t);
  fixture.json('automation-results.json', { tests: [
    { title: 'Untitled', caseId: null },
    { title: 'TC-99 Unknown', caseId: 'TC-99' },
  ] });
  assert.deepEqual(failed(fixture), ['C10']);
  assert.deepEqual(problemsOf(fixture, 'C10'), [
    'Untitled: no caseId is not an approved case',
    'TC-99 Unknown: TC-99 is not an approved case',
    'TC-01 has no automated test',
    'TC-02 has no automated test',
  ]);
});

test('C10 exempts approved manual cases without PASS or FAIL', (t) => {
  const fixture = automationRun(t);
  const results = readJson(join(fixture.run, 'results.json'));
  results.cases[0].status = 'BLOCKED';
  fixture.json('results.json', results);
  const automation = readJson(join(fixture.run, 'automation-results.json'));
  automation.tests.shift();
  fixture.json('automation-results.json', automation);
  assert.deepEqual(failed(fixture), []);
});

test('C10 rejects off-host spec URLs and forbidden Playwright calls', (t) => {
  const fixture = automationRun(t);
  fixture.text('automation/cart.spec.ts', [
    "test.only('TC-01 Add', async ({ page }) => {",
    "  await page.goto('http://example.test/cart');",
    "  await page.goto('https://practicesoftwaretesting.com.example.test/cart');",
    '  await page.waitForTimeout(100);',
    '});',
    "test . skip('TC-02 Remove', async () => {});",
  ].join('\n'));
  assert.deepEqual(failed(fixture), ['C10']);
  assert.deepEqual(problemsOf(fixture, 'C10'), [
    'cart.spec.ts: URL is not on an allowed host: http://example.test/cart',
    'cart.spec.ts: URL is not on an allowed host: https://practicesoftwaretesting.com.example.test/cart',
    'cart.spec.ts: contains test.only',
    'cart.spec.ts: contains test.skip',
    'cart.spec.ts: contains waitForTimeout',
  ]);
});

test('C11 requires all tests to pass for manual PASS and one failure for manual FAIL', (t) => {
  const fixture = automationRun(t);
  const automation = readJson(join(fixture.run, 'automation-results.json'));
  automation.tests[1].status = 'passed';
  automation.tests.push({ title: 'TC-01 Check again', caseId: 'TC-01', status: 'failed' });
  fixture.json('automation-results.json', automation);
  assert.deepEqual(failed(fixture), ['C11']);
  assert.deepEqual(problemsOf(fixture, 'C11'), [
    'TC-01 manual PASS, automated failed',
    'TC-02 manual FAIL, automated passed',
  ]);
  automation.tests.push({ title: 'TC-02 Check again', caseId: 'TC-02', status: 'failed' });
  fixture.json('automation-results.json', automation);
  assert.deepEqual(problemsOf(fixture, 'C11'), ['TC-01 manual PASS, automated failed']);
});

test('C11 treats skipped and timed-out tests as neither passes nor failures', (t) => {
  const fixture = automationRun(t);
  fixture.json('automation-results.json', { tests: [
    { title: 'TC-01 Add', caseId: 'TC-01', status: 'skipped' },
    { title: 'TC-02 Remove', caseId: 'TC-02', status: 'timedOut' },
  ] });
  assert.deepEqual(problemsOf(fixture, 'C11'), [
    'TC-01 manual PASS, automated skipped',
    'TC-02 manual FAIL, automated timedOut',
  ]);
});

test('C11 accepts a mismatch explained by a nonblank automationNote for that case', (t) => {
  const fixture = automationRun(t);
  const automation = readJson(join(fixture.run, 'automation-results.json'));
  automation.tests[1].status = 'passed';
  fixture.json('automation-results.json', automation);
  const defects = readJson(join(fixture.run, 'defects.json'));
  for (const note of [undefined, '  ', 42]) {
    defects.defects[0].automationNote = note;
    fixture.json('defects.json', defects);
    assert.deepEqual(problemsOf(fixture, 'C11'), ['TC-02 manual FAIL, automated passed']);
  }
  defects.defects[0].automationNote = 'The data differed between runs.';
  fixture.json('defects.json', defects);
  assert.deepEqual(failed(fixture), []);
});

function runCopiedScript(dir, script, files = []) {
  const repo = resolve(import.meta.dirname, '..');
  for (const file of [script, ...files]) {
    const target = join(dir, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(repo, file), target);
  }
  return execFileSync(process.execPath, [join(dir, script)], { cwd: dir, encoding: 'utf8' });
}

test('new-run records and prints a handover only when present', (t) => {
  for (const withHandover of [true, false]) {
    const { dir } = buildRun({ withHandover });
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const output = runCopiedScript(dir, 'scripts/new-run.mjs');
    const active = readText(join(dir, 'qa-output/.active-run'));
    const run = readJson(join(dir, 'qa-output/runs', active, 'run.json'));
    assert.equal(Object.hasOwn(run, 'handover'), withHandover);
    if (withHandover) assert.equal(run.handover, 'handover/test-prd.md');
    assert.equal(output.split(/\r?\n/).includes('Handover: handover/test-prd.md'), withHandover);
  }
});

test('check-plan prints handover gap counts only when a handover is recorded', (t) => {
  for (const withHandover of [true, false]) {
    const { dir } = buildRun({ withHandover });
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const output = runCopiedScript(dir, 'scripts/check-plan.mjs', ['scripts/validate-run.mjs', '.claude/hooks/guard.mjs']);
    if (withHandover) {
      assert.match(output, /01-requirements\.json[^\r\n]*\r?\nhandover gaps: 3 \(differs 1, missing 1, extra 1\)/);
    } else {
      assert.doesNotMatch(output, /handover gaps:/);
    }
  }
});

test('C5 matches a quote containing double quotes against the JSON-encoded tool log', () => {
  const fixture = buildRun();
  // A snapshot line as Playwright MCP returns it; the hook stores the reply JSON-encoded (\" in the file).
  writeFileSync(join(fixture.run, 'tool-log.jsonl'), JSON.stringify({
    at: '2026-01-01T10:05:00Z', tool: 'mcp__playwright__browser_snapshot', input: {},
    response: 'Product added to shopping cart. Total $10.00\n- cell "$1,400.85" [ref=f3e263]',
  }));
  fixture.json('results.json', { cases: [
    { id: 'TC-01', status: 'PASS', evidence: [{ type: 'observed-text', text: 'cell "$1,400.85"' }] },
    { id: 'TC-02', status: 'FAIL', evidence: [{ type: 'screenshot', file: 'evidence/TC-02.png' }] },
  ] });
  assert.deepEqual(problemsOf(fixture, 'C5'), []);
});
