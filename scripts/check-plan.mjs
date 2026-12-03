#!/usr/bin/env node
// Quick structural check of the plan-phase outputs in the active run, for the orchestrator to call between stages.
// Usage: npm run check-plan
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { activeRunDir } from '../.claude/hooks/guard.mjs';
import { readJson, acIds } from './validate-run.mjs';

const projectDir = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
const runDir = activeRunDir(config, projectDir);
if (!runDir) {
  console.log('No active run. A person starts one with: npm run new-run');
  process.exit(1);
}

const run = readJson(join(runDir, 'run.json'));
console.log(`Run folder: ${runDir}`);
console.log(`PRD: ${run?.prd}`);
const report = (name, ok, detail) => console.log(`${ok ? 'OK     ' : 'MISSING'} ${name}${detail ? `  ${detail}` : ''}`);

const reqs = readJson(join(runDir, '01-requirements.json'));
report('01-requirements.json', Boolean(reqs), reqs && `${reqs.requirements?.length ?? 0} requirements, ${acIds(reqs).length} ACs, ${reqs.clarifications?.length ?? 0} clarifications`);
if (run && Object.hasOwn(run, 'handover')) {
  const gaps = Array.isArray(reqs?.handoverGaps) ? reqs.handoverGaps : [];
  const counts = config.handoverGapKinds.map((kind) => `${kind} ${gaps.filter((gap) => gap?.kind === kind).length}`);
  console.log(`handover gaps: ${gaps.length} (${counts.join(', ')})`);
}
const cases = readJson(join(runDir, 'test-cases.json'))?.cases;
if (cases) {
  const covered = new Set(cases.flatMap((c) => c.acceptanceCriteria ?? []));
  const uncovered = acIds(reqs).filter((ac) => !covered.has(ac));
  report('test-cases.json', true, `${cases.length} cases; ACs without a case: ${uncovered.join(', ') || 'none'}`);
} else {
  report('test-cases.json', existsSync(join(runDir, 'test-cases.json')) ? false : false, 'not written yet or invalid JSON');
}
const review = readJson(join(runDir, '03-coverage-review.json'));
report('03-coverage-review.json', Boolean(review), review && `verdict ${review.verdict}, ${review.findings?.length ?? 0} findings`);
