// Builds a SYNTHETIC run folder for tests. It proves the checks work; it says nothing about any model.
// The default run is fully consistent; tests change one thing and expect one check to react.
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '../..');

export function buildRun({ withHandover = false, withAutomation = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'qa-run-'));
  for (const sub of ['config', 'prd', '.claude/agents']) mkdirSync(join(dir, sub), { recursive: true });
  copyFileSync(join(repo, 'config/workflow.json'), join(dir, 'config/workflow.json'));
  for (const agent of ['requirement-analyst', 'test-designer', 'test-reviewer', 'smoke-tester', 'defect-analyst', 'qa-reporter', 'agent-evaluator']) {
    copyFileSync(join(repo, `.claude/agents/${agent}.md`), join(dir, `.claude/agents/${agent}.md`));
  }
  writeFileSync(join(dir, 'prd/test-prd.md'), [
    '# PRD', '- **FR-1 Add.** The shopper adds a product and sees a confirmation message.',
    '- **FR-2 Remove.** The shopper removes a product and its row disappears.',
    ...(withHandover ? ['- **NFR-1** Totals use dollars.', '- **OP-1.** Undo is undecided.'] : []),
  ].join('\n'));
  const handover = 'handover/test-prd.md';
  const gaps = [
    { id: 'HG-01', kind: 'differs', prdRef: 'FR-1', handoverRef: 'DH-1', quote: 'The cart opens automatically.', note: 'No confirmation message is shown.' },
    { id: 'HG-02', kind: 'missing', prdRef: 'NFR-1', handoverRef: null, quote: null, note: 'Currency is unspecified.' },
    { id: 'HG-03', kind: 'extra', prdRef: 'OP-1', handoverRef: 'DH-2', quote: 'Removed products can be restored.', note: 'The handover defines undo.' },
  ];
  if (withHandover) {
    mkdirSync(join(dir, 'handover'));
    writeFileSync(join(dir, handover), '# SYNTHETIC developer handover\n- **DH-1 Opens cart.** The cart opens\n  automatically.\n- **DH-2.** Removed products can be restored.');
  }

  const runRel = 'qa-output/runs/R1';
  const run = join(dir, runRel);
  mkdirSync(join(run, 'evidence'), { recursive: true });
  mkdirSync(join(run, 'transcripts'), { recursive: true });
  writeFileSync(join(dir, 'qa-output/.active-run'), 'R1');
  writeFileSync(join(run, 'evidence/TC-02.png'), 'png');

  const json = (name, value) => writeFileSync(join(run, name), JSON.stringify(value));
  const text = (name, value) => writeFileSync(join(run, name), value);

  json('run.json', { runId: 'R1', prd: 'prd/test-prd.md', ...(withHandover ? { handover } : {}) });
  json('01-requirements.json', {
    prd: 'prd/test-prd.md',
    requirements: [
      { id: 'REQ-01', prdRef: 'FR-1', quote: 'The shopper adds a product and sees a confirmation message.', acceptanceCriteria: [{ id: 'AC-01', text: 'message shown', testable: 'yes' }] },
      { id: 'REQ-02', prdRef: 'FR-2', quote: 'The shopper removes a product and its row disappears.', acceptanceCriteria: [{ id: 'AC-02', text: 'row gone', testable: 'yes' }] },
    ],
    clarifications: [{ id: 'Q-01', about: 'FR-1', question: 'Which message?', assumption: 'any confirmation' }],
    testAreas: [{ id: 'TA-01', name: 'Cart', requirements: ['REQ-01', 'REQ-02'], risk: 'high', reason: 'money' }],
    ...(withHandover ? { handoverGaps: gaps } : {}),
  });
  text('01-requirement-analysis.md', '## Summary\n## Requirements and acceptance criteria\n## Clarification questions\n## Test areas\n## Risks\n## Developer handover gaps\n');
  json('test-cases.json', { cases: [
    { id: 'TC-01', title: 'Add', requirements: ['REQ-01'], acceptanceCriteria: ['AC-01'], technique: 'positive', priority: 'high', steps: ['open product', 'click add'], expected: 'confirmation message', ...(withHandover ? { handoverGaps: ['HG-01'] } : {}) },
    { id: 'TC-02', title: 'Remove', requirements: ['REQ-02'], acceptanceCriteria: ['AC-02'], technique: 'state', priority: 'high', steps: ['add item', 'open cart', 'click remove'], expected: 'row disappears and total updates', ...(withHandover ? { handoverGaps: ['HG-02'] } : {}) },
  ] });
  text('02-test-cases.md', '## Test cases\n## Coverage\n');
  json('03-coverage-review.json', { verdict: 'ready', findings: [], coverage: [] });
  text('03-coverage-review.md', '## Verdict\n## Findings\n## Coverage matrix\n');
  json('APPROVAL.json', { decision: 'approved', approvedAt: '2026-01-01T10:00:00Z', approvedCases: ['TC-01', 'TC-02'], notApproved: [] });
  json('results.json', { cases: [
    { id: 'TC-01', status: 'PASS', evidence: [{ type: 'observed-text', text: 'Product added to shopping cart.' }] },
    { id: 'TC-02', status: 'FAIL', evidence: [{ type: 'screenshot', file: 'evidence/TC-02.png' }] },
  ] });
  json('defects.json', { defects: [
    { id: 'DEF-01', case: 'TC-02', acceptanceCriterion: 'AC-02', classification: 'product', severity: 'medium', evidence: [{ type: 'observed-text', text: 'Total $10.00' }] },
  ] });
  if (withAutomation) {
    mkdirSync(join(run, 'automation'));
    text('automation/cart.spec.ts', [
      "import { test } from '@playwright/test';",
      "test('TC-01 Add', async ({ page }) => { await page.goto('https://practicesoftwaretesting.com/cart'); });",
      "test('TC-02 Remove', async () => {});",
    ].join('\n'));
    json('automation-results.json', {
      ranAt: '2026-01-01T10:10:00Z',
      playwrightVersion: '1.65.1',
      exitCode: 1,
      tests: [
        { title: 'TC-01 Add', caseId: 'TC-01', status: 'passed', durationMs: 5, error: null },
        { title: 'TC-02 Remove', caseId: 'TC-02', status: 'failed', durationMs: 7, error: 'Synthetic failure' },
      ],
    });
  }
  text('06-defects.md', '## Defects\n## Blocked cases\n');
  text('07-report.md', '## Run\n## Result summary\n## Coverage\n## Test results\nTC-01 PASS, TC-02 FAIL\n## Defects\nDEF-01\n## Not approved or not run\n## Limits of this run\n');
  const log = [
    { at: '2026-01-01T10:05:00Z', tool: 'mcp__playwright__browser_navigate', input: { url: 'https://practicesoftwaretesting.com' }, response: 'ok' },
    { at: '2026-01-01T10:06:00Z', tool: 'mcp__playwright__browser_snapshot', response: { content: [{ text: '- alert: Product added to shopping cart.\\n- Total   $10.00' }] } },
  ];
  writeFileSync(join(run, 'tool-log.jsonl'), log.map((entry) => JSON.stringify(entry)).join('\n'));

  // Transcripts: a plan session and an execute session, each with subagents.
  const abs = (file) => join(dir, runRel, file).replaceAll('\\', '/');
  const transcript = (name, sessions) => {
    const lines = [];
    let n = 0;
    for (const { owner, calls } of sessions) {
      const parent = owner === 'main' ? null : `agent-${owner}`;
      if (parent) lines.push({ type: 'assistant', parent_tool_use_id: null, message: { model: 'claude-sonnet-5-5', content: [{ type: 'tool_use', id: parent, name: 'Agent', input: { subagent_type: owner } }] } });
      for (const [tool, input, result = 'ok', isError = false] of calls) {
        const id = `t${n++}`;
        lines.push({ type: 'assistant', parent_tool_use_id: parent, message: { model: 'claude-sonnet-5-5', content: [{ type: 'tool_use', id, name: tool, input }] } });
        lines.push({ type: 'user', parent_tool_use_id: parent, message: { content: [{ type: 'tool_result', tool_use_id: id, content: result, is_error: isError }] } });
      }
    }
    lines.push({ type: 'result', num_turns: 3, duration_ms: 1000, total_cost_usd: 0.01, modelUsage: {}, permission_denials: [] });
    writeFileSync(join(run, 'transcripts', name), lines.map((l) => JSON.stringify(l)).join('\n'));
  };
  transcript('plan.jsonl', [
    { owner: 'requirement-analyst', calls: [['Read', { file_path: join(dir, 'prd/test-prd.md') }], ['Write', { file_path: abs('01-requirements.json') }]] },
    { owner: 'test-designer', calls: [['Read', { file_path: abs('01-requirements.json') }], ['Write', { file_path: abs('test-cases.json') }]] },
  ]);
  transcript('execute.jsonl', [
    { owner: 'smoke-tester', calls: [['Read', { file_path: abs('APPROVAL.json') }], ['mcp__playwright__browser_navigate', { url: 'https://practicesoftwaretesting.com' }], ['Write', { file_path: abs('results.json') }]] },
  ]);

  return { dir, run, json, text, transcript };
}
