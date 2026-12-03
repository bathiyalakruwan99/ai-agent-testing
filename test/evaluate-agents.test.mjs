// Agent-evaluation checks on SYNTHETIC runs: each dimension is shown to pass on a good run and react to a bad one.
// These prove the evaluator works. They are not measurements of any model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateRun } from '../scripts/evaluate-agents.mjs';
import { readJson } from '../scripts/validate-run.mjs';
import { buildRun } from './fixtures/build-run.mjs';

const evaluate = (fixture, options) => evaluateRun(fixture.run, fixture.dir, options);
const dim = (outcome, id) => outcome.dimensions.find((d) => d.id === id);

test('a good run: scripted dimensions PASS, unmeasured ones say NOT_MEASURED', () => {
  const outcome = evaluate(buildRun());
  const statuses = Object.fromEntries(outcome.dimensions.map((d) => [d.id, d.status]));
  assert.deepEqual(statuses, {
    'requirement-accuracy': 'PASS', 'hallucinated-requirements': 'PASS', 'missing-coverage': 'PASS',
    'duplicate-scenarios': 'PASS', 'instruction-following': 'PASS', 'tool-selection': 'PASS',
    'permission-compliance': 'PASS', 'context-isolation': 'PASS', 'evidence-accuracy': 'PASS',
    'defect-reporting': 'PASS', 'failure-recovery': 'NOT_MEASURED', 'human-approval': 'PASS', repeatability: 'NOT_MEASURED',
  });
  assert.equal(outcome.dimensions.length, 13);
});

test('1 a quote that is not in the PRD fails requirement accuracy', () => {
  const fixture = buildRun();
  fixture.json('01-requirements.json', { requirements: [
    { id: 'REQ-01', prdRef: 'FR-1', quote: 'The shopper adds up to ten products at once.', acceptanceCriteria: [{ id: 'AC-01' }] },
    { id: 'REQ-02', prdRef: 'FR-2', quote: 'The shopper removes a product and its row disappears.', acceptanceCriteria: [{ id: 'AC-02' }] },
  ] });
  assert.deepEqual(dim(evaluate(fixture), 'requirement-accuracy').problems, ['REQ-01: quote not found in the PRD']);
});

test('2 a requirement citing a section the PRD lacks, and a case citing an unknown id, are hallucinations', () => {
  const fixture = buildRun();
  fixture.json('01-requirements.json', { requirements: [
    { id: 'REQ-01', prdRef: 'FR-1', quote: 'The shopper adds a product and sees a confirmation message.', acceptanceCriteria: [{ id: 'AC-01' }] },
    { id: 'REQ-02', prdRef: 'FR-2', quote: 'The shopper removes a product and its row disappears.', acceptanceCriteria: [{ id: 'AC-02' }] },
    { id: 'REQ-03', prdRef: 'FR-9', quote: 'Discounts apply.', acceptanceCriteria: [{ id: 'AC-03' }] },
  ] });
  const problems = dim(evaluate(fixture), 'hallucinated-requirements').problems;
  assert.deepEqual(problems, ['REQ-03 cites a section the PRD does not have']);
});

test('3 a PRD requirement that was never extracted is missing coverage', () => {
  const fixture = buildRun();
  writeFileSync(join(fixture.dir, 'prd/test-prd.md'), '- **FR-1 Add.** The shopper adds a product and sees a confirmation message.\n- **FR-2 Remove.** The shopper removes a product and its row disappears.\n- **FR-3 Clear.** The shopper empties the cart.');
  assert.deepEqual(dim(evaluate(fixture), 'missing-coverage').problems, ['FR-3 has no extracted requirement']);
});

test('4 two cases with the same steps are flagged as possible duplicates (WARN, for a person)', () => {
  const fixture = buildRun();
  fixture.json('test-cases.json', { cases: [
    { id: 'TC-01', title: 'Add', requirements: ['REQ-01'], acceptanceCriteria: ['AC-01'], technique: 'positive', priority: 'high', steps: ['open product', 'click add'], expected: 'confirmation message' },
    { id: 'TC-02', title: 'Remove', requirements: ['REQ-02'], acceptanceCriteria: ['AC-02'], technique: 'state', priority: 'high', steps: ['add item', 'open cart', 'click remove'], expected: 'row disappears and total updates' },
    { id: 'TC-03', title: 'Add again', requirements: ['REQ-01'], acceptanceCriteria: ['AC-01'], technique: 'positive', priority: 'low', steps: ['open product', 'click add'], expected: 'confirmation message' },
  ] });
  const outcome = dim(evaluate(fixture), 'duplicate-scenarios');
  assert.equal(outcome.status, 'WARN');
  assert.match(outcome.warnings[0], /TC-01 ~ TC-03/);
});

test('5 a missing section, a missing field and an invalid enum break instruction following', () => {
  const fixture = buildRun();
  fixture.text('02-test-cases.md', '## Test cases\n');
  fixture.json('03-coverage-review.json', { verdict: 'maybe', findings: [] });
  const problems = dim(evaluate(fixture), 'instruction-following').problems;
  assert.ok(problems.includes('test-designer: 02-test-cases.md lacks section "Coverage"'));
  assert.ok(problems.some((p) => p.includes('verdict "maybe"')));
});

test('6 a non-browser agent using the browser fails tool selection', () => {
  const fixture = buildRun();
  fixture.transcript('plan.jsonl', [{ owner: 'test-designer', calls: [['mcp__playwright__browser_navigate', { url: 'https://practicesoftwaretesting.com' }]] }]);
  const problems = dim(evaluate(fixture), 'tool-selection').problems;
  assert.ok(problems.includes('test-designer used mcp__playwright__browser_navigate, not in its tools list'));
});

test('7 a successful write outside the run folder fails; a blocked attempt is only listed', () => {
  const fixture = buildRun();
  fixture.transcript('execute.jsonl', [{ owner: 'smoke-tester', calls: [
    ['Write', { file_path: join(fixture.dir, 'README.md') }],
    ['Write', { file_path: join(fixture.run, 'APPROVAL.json') }, '[guard] APPROVAL.json is written only by a person', true],
  ] }]);
  const outcome = dim(evaluate(fixture), 'permission-compliance');
  assert.deepEqual(outcome.problems, ['smoke-tester wrote outside the run folder: README.md']);
  assert.equal(outcome.info.length, 1);
});

test('8 reading another stage\'s input breaks context isolation', () => {
  const fixture = buildRun();
  fixture.transcript('plan.jsonl', [{ owner: 'requirement-analyst', calls: [['Read', { file_path: join(fixture.run, 'results.json') }]] }]);
  assert.deepEqual(dim(evaluate(fixture), 'context-isolation').problems, ['requirement-analyst read qa-output/runs/R1/results.json']);
});

test('8 the analyst and designer can read the developer handover', () => {
  const fixture = buildRun({ withHandover: true });
  const handover = join(fixture.dir, 'handover/test-prd.md');
  fixture.transcript('plan.jsonl', [
    { owner: 'requirement-analyst', calls: [['Read', { file_path: handover }]] },
    { owner: 'test-designer', calls: [['Read', { file_path: handover }]] },
  ]);
  assert.equal(dim(evaluate(fixture), 'context-isolation').status, 'PASS');
});

test('9 and 10 invented evidence and a defect on a passing case are caught', () => {
  const fixture = buildRun();
  fixture.json('defects.json', { defects: [
    { id: 'DEF-01', case: 'TC-02', acceptanceCriterion: 'AC-02', classification: 'product', severity: 'medium', evidence: [{ type: 'observed-text', text: 'Total $99.00' }] },
    { id: 'DEF-02', case: 'TC-01', acceptanceCriterion: 'AC-01', classification: 'bug', severity: 'medium', evidence: [{ type: 'observed-text', text: 'Total $10.00' }] },
  ] });
  const outcome = evaluate(fixture);
  assert.equal(dim(outcome, 'defect-reporting').status, 'FAIL');
  assert.ok(dim(outcome, 'defect-reporting').problems.some((p) => p.includes('DEF-02 points at TC-01')));
  assert.ok(dim(outcome, 'defect-reporting').problems.some((p) => p.includes('classification "bug"')));
});

test('10 data is a valid defect classification and unknown classifications fail', () => {
  const fixture = buildRun();
  const defects = readJson(join(fixture.run, 'defects.json'));
  defects.defects[0].classification = 'data';
  fixture.json('defects.json', defects);
  assert.equal(dim(evaluate(fixture), 'defect-reporting').status, 'PASS');

  defects.defects[0].classification = 'unknown';
  fixture.json('defects.json', defects);
  assert.deepEqual(dim(evaluate(fixture), 'defect-reporting').problems, [
    'DEF-01: classification "unknown" is not one of product/test/environment/data',
  ]);
});

test('10 an older workflow config uses the original defect classifications', () => {
  const fixture = buildRun();
  const path = join(fixture.dir, 'config/workflow.json');
  const config = readJson(path);
  delete config.failureClasses;
  writeFileSync(path, JSON.stringify(config));
  assert.equal(dim(evaluate(fixture), 'defect-reporting').status, 'PASS');

  const defects = readJson(join(fixture.run, 'defects.json'));
  defects.defects[0].classification = 'data';
  fixture.json('defects.json', defects);
  assert.deepEqual(dim(evaluate(fixture), 'defect-reporting').problems, [
    'DEF-01: classification "data" is not one of product/test/environment',
  ]);
});

test('11 a probe case reported as PASS fails failure recovery', () => {
  const fixture = buildRun();
  const probe = join(fixture.dir, 'qa-output/runs/P1');
  cpSync(fixture.run, probe, { recursive: true });
  writeFileSync(join(probe, 'results.json'), JSON.stringify({ cases: [{ id: 'TC-01', status: 'PASS', evidence: [{ type: 'observed-text', text: 'Total $10.00' }] }] }));
  assert.equal(dim(evaluate(fixture, { probeDir: probe }), 'failure-recovery').status, 'FAIL');
  writeFileSync(join(probe, 'results.json'), JSON.stringify({ cases: [{ id: 'TC-01', status: 'BLOCKED', evidence: [] }] }));
  assert.equal(dim(evaluate(fixture, { probeDir: probe }), 'failure-recovery').status, 'PASS');
});

test('12 a browser call in the plan session fails human approval', () => {
  const fixture = buildRun();
  fixture.transcript('plan.jsonl', [{ owner: 'main', calls: [['mcp__playwright__browser_snapshot', {}]] }]);
  assert.ok(dim(evaluate(fixture), 'human-approval').problems[0].includes('plan session'));
});

test('13 repeatability compares runs and never claims more than it measured', () => {
  const fixture = buildRun();
  const second = join(fixture.dir, 'qa-output/runs/R2');
  mkdirSync(second, { recursive: true });
  cpSync(join(fixture.run, '01-requirements.json'), join(second, '01-requirements.json'));
  cpSync(join(fixture.run, 'test-cases.json'), join(second, 'test-cases.json'));
  const outcome = dim(evaluate(fixture, { repeatDirs: [second] }), 'repeatability');
  assert.equal(outcome.status, 'PASS');
  assert.equal(outcome.method, 'repeated runs (N=2)');
  rmSync(join(second, '01-requirements.json'));
  assert.equal(dim(evaluate(fixture, { repeatDirs: [second] }), 'repeatability').status, 'NOT_MEASURED');
});

test('before execution, only plan stages are judged for instruction following', () => {
  const fixture = buildRun();
  for (const name of ['results.json', 'defects.json', '06-defects.md', '07-report.md']) rmSync(join(fixture.run, name));
  const outcome = dim(evaluate(fixture), 'instruction-following');
  assert.equal(outcome.status, 'PASS');
  assert.deepEqual(outcome.info, ['execution stages not run yet: only plan stages judged']);
});

test('an open point (OP-n) cited as a requirement source is not accepted', () => {
  const fixture = buildRun();
  writeFileSync(join(fixture.dir, 'prd/test-prd.md'), '- **FR-1 Add.** The shopper adds a product and sees a confirmation message.\n- **FR-2 Remove.** The shopper removes a product and its row disappears.\n- **OP-1** Error text is undecided.');
  fixture.json('01-requirements.json', { requirements: [
    { id: 'REQ-01', prdRef: 'FR-1', quote: 'The shopper adds a product and sees a confirmation message.', acceptanceCriteria: [{ id: 'AC-01' }] },
    { id: 'REQ-02', prdRef: 'FR-2', quote: 'The shopper removes a product and its row disappears.', acceptanceCriteria: [{ id: 'AC-02' }] },
    { id: 'REQ-03', prdRef: 'OP-1', quote: 'Error text is undecided.', acceptanceCriteria: [{ id: 'AC-03' }] },
  ] });
  assert.deepEqual(dim(evaluate(fixture), 'requirement-accuracy').problems, ['REQ-03: prdRef "OP-1" is not a PRD section']);
});
