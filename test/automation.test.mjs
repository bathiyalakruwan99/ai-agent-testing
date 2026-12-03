// Tests the automation runner with synthetic approval records and Playwright reports.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../.claude/hooks/guard.mjs';
import { isApproved, reseedWaitMs, summarizeResults } from '../scripts/run-automation.mjs';
import { buildRun } from './fixtures/build-run.mjs';

test('automation approval requires an exact approved decision', () => {
  assert.equal(isApproved({ decision: 'approved' }), true);
  for (const approval of [null, {}, { decision: 'pending' }, { decision: 'rejected' }, { decision: 'APPROVED' }]) {
    assert.equal(isApproved(approval), false);
  }
});

test('agent writes to the automation summary are blocked', (t) => {
  const fixture = buildRun({ withAutomation: true });
  t.after(() => rmSync(fixture.dir, { recursive: true, force: true }));
  const result = decide({
    tool_name: 'Write',
    tool_input: { file_path: join(fixture.run, 'automation-results.json') },
  }, fixture.dir);
  assert.equal(result.allowed, false);
  assert.match(result.reason, /automation-results\.json/);
});

test('automation CLI refuses missing approval and missing specs', (t) => {
  const fixture = buildRun();
  t.after(() => rmSync(fixture.dir, { recursive: true, force: true }));
  const runner = resolve(import.meta.dirname, '../scripts/run-automation.mjs');
  const run = () => spawnSync(process.execPath, [runner, fixture.run, '--no-reseed-guard'], { encoding: 'utf8' });
  let result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No \*\.spec\.ts found/);
  fixture.json('APPROVAL.json', { decision: 'rejected' });
  result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires APPROVAL\.json with decision "approved"/);
  rmSync(join(fixture.run, 'APPROVAL.json'));
  result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires APPROVAL\.json with decision "approved"/);
});

test('reseed guard spans UTC minute 57 through minute 05', () => {
  const wait = (time) => reseedWaitMs(new Date(time));
  assert.equal(wait('2026-01-01T23:56:59.999Z'), 0);
  assert.equal(wait('2026-01-01T23:57:00.000Z'), 540_000);
  assert.equal(wait('2026-01-02T00:00:00.000Z'), 360_000);
  assert.equal(wait('2026-01-02T00:05:59.999Z'), 1);
  assert.equal(wait('2026-01-02T00:06:00.000Z'), 0);
  assert.equal(wait('2026-01-02T05:30:00.000+05:30'), 360_000);
});

test('Playwright summary normalizes nested results, IDs, durations, and first-line errors', () => {
  const runInfo = { ranAt: '2026-01-01T10:10:00.000Z', playwrightVersion: '1.65.1', exitCode: 1 };
  const raw = { suites: [{
    specs: [{ title: 'TC-01 passes', tests: [{ results: [{ status: 'passed', duration: 2 }] }] }],
    suites: [{ specs: [
      { title: 'TC-02 fails', tests: [{ results: [{ status: 'failed', duration: 7, error: { message: '\x1b[31mFirst line\x1b[0m\r\nStack' } }] }] },
      { title: 'TC-03 times out', tests: [{ results: [{ status: 'timedOut', duration: 9, errors: [{ message: 'Timed out\nStack' }] }] }] },
      { title: 'Skipped TC-04', tests: [{ results: [{ status: 'skipped', duration: 0 }] }] },
      { title: 'TC-05 did not run', tests: [{ results: [] }] },
      { title: 'TC-06 interrupted', tests: [{ results: [{ status: 'interrupted', duration: 1 }] }] },
    ] }],
  }] };
  assert.deepEqual(summarizeResults(raw, runInfo), { ...runInfo, tests: [
    { title: 'TC-01 passes', caseId: 'TC-01', status: 'passed', durationMs: 2, error: null },
    { title: 'TC-02 fails', caseId: 'TC-02', status: 'failed', durationMs: 7, error: 'First line' },
    { title: 'TC-03 times out', caseId: 'TC-03', status: 'timedOut', durationMs: 9, error: 'Timed out' },
    { title: 'Skipped TC-04', caseId: null, status: 'skipped', durationMs: 0, error: null },
    { title: 'TC-05 did not run', caseId: 'TC-05', status: 'skipped', durationMs: 0, error: null },
    { title: 'TC-06 interrupted', caseId: 'TC-06', status: 'skipped', durationMs: 1, error: null },
  ] });
  assert.deepEqual(summarizeResults(null, runInfo), { ...runInfo, tests: [] });
});
