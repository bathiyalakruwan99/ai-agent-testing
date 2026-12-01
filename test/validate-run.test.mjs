// Run-integrity checks (C1-C8) on a SYNTHETIC run. Proves the checks work; says nothing about any model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateRun } from '../scripts/validate-run.mjs';
import { buildRun } from './fixtures/build-run.mjs';

const failed = ({ dir, run }) => validateRun(run, dir).checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
const problemsOf = ({ dir, run }, id) => validateRun(run, dir).checks.find((c) => c.id === id).problems;

test('a consistent run passes every check', () => {
  assert.deepEqual(failed(buildRun()), []);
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
