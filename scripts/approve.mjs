#!/usr/bin/env node
// HUMAN APPROVAL GATE. Run this yourself after reading 02-test-cases.md and 03-coverage-review.md.
// Agents are blocked from running it (.claude/hooks/guard.mjs and the deny rule in .claude/settings.json).
//
// Usage:
//   npm run approve                                       (shows what you are approving, changes nothing)
//   npm run approve -- --by "Your Name" --cases all
//   npm run approve -- --by "Your Name" --cases TC-01,TC-02 --note "the rest next sprint"
//   npm run approve -- --by "Your Name" --reject --note "FR-4 needs a boundary case"
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { activeRunDir } from '../.claude/hooks/guard.mjs';

const projectDir = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
const { values } = parseArgs({
  options: { by: { type: 'string' }, cases: { type: 'string' }, note: { type: 'string' }, reject: { type: 'boolean' } },
});

const runDir = activeRunDir(config, projectDir);
if (!runDir) fail('No active run. Start one with: npm run new-run');

const designed = readJson('test-cases.json', 'run the plan phase first')?.cases ?? [];
const review = readJson('03-coverage-review.json', 'the coverage review is missing; run the plan phase first');

// Show the person what they are about to approve.
console.log(`Run: ${runDir}`);
console.log(`Designed cases: ${designed.length}  (${designed.map((c) => c.id).join(', ')})`);
console.log(`Independent coverage review: ${review.verdict}, ${review.findings?.length ?? 0} finding(s)`);
for (const finding of review.findings ?? []) {
  console.log(`  - ${finding.id} [${finding.severity}] ${finding.type}: ${finding.detail}`);
}
if (!values.by) {
  console.log('\nNothing written. To decide, add: --by "Your Name" --cases all | --cases TC-01,TC-02 | --reject --note "..."');
  process.exit(0);
}

const ids = designed.map((c) => c.id);
let approvedCases = [];
if (!values.reject) {
  if (!values.cases) fail('Choose cases: --cases all  or  --cases TC-01,TC-02');
  approvedCases = values.cases === 'all' ? ids : values.cases.split(',').map((id) => id.trim());
  const unknown = approvedCases.filter((id) => !ids.includes(id));
  if (unknown.length) fail(`Unknown case ids: ${unknown.join(', ')}`);
}

const approval = {
  decision: values.reject ? 'rejected' : 'approved',
  approvedBy: values.by,
  approvedAt: new Date().toISOString(),
  approvedCases,
  notApproved: ids.filter((id) => !approvedCases.includes(id)),
  reviewVerdictSeen: review.verdict,
  note: values.note ?? '',
};
writeFileSync(resolve(runDir, config.approvalFile), `${JSON.stringify(approval, null, 2)}\n`);
console.log(`\n${approval.decision.toUpperCase()}: ${approvedCases.length} of ${ids.length} cases. Written ${config.approvalFile}.`);

function readJson(name, hint) {
  try {
    return JSON.parse(readFileSync(resolve(runDir, name), 'utf8'));
  } catch {
    fail(`${name} is missing or invalid: ${hint}.`);
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
