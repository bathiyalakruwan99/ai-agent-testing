#!/usr/bin/env node
// Start a new workflow run: creates qa-output/runs/<time>-<prd>/ and marks it active.
// Usage: npm run new-run                       (uses the only PRD in prd/)
//        npm run new-run -- toolshop-cart-prd  (choose a PRD by file name)
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const projectDir = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
const prds = readdirSync(resolve(projectDir, 'prd')).filter((name) => name.endsWith('.md')).map((name) => name.slice(0, -3));
const prd = process.argv[2] ?? (prds.length === 1 ? prds[0] : undefined);

if (!prd || !existsSync(resolve(projectDir, 'prd', `${prd}.md`))) {
  console.error(`Usage: npm run new-run -- <prd name>   Available: ${prds.join(', ')}`);
  process.exit(1);
}

// e.g. 2026-12-01T1830-toolshop-cart-prd (UTC, sortable, safe file name on Windows)
const stamp = new Date().toISOString().slice(0, 16).replace(/:/g, '');
const runId = `${stamp}-${prd}`;
const runDir = resolve(projectDir, config.runsDir, runId);
mkdirSync(resolve(runDir, 'evidence'), { recursive: true });
mkdirSync(resolve(runDir, 'transcripts'), { recursive: true });
const run = { runId, prd: `prd/${prd}.md`, startedAt: new Date().toISOString() };
const handover = `handover/${prd}.md`;
if (existsSync(resolve(projectDir, handover))) run.handover = handover;
writeFileSync(resolve(runDir, 'run.json'), `${JSON.stringify(run, null, 2)}\n`);
writeFileSync(resolve(projectDir, config.activeRunFile), runId);

console.log(`Active run: ${config.runsDir}/${runId}`);
if (run.handover) console.log(`Handover: ${run.handover}`);
console.log('Next: in Claude Code, "Run the qa-workflow skill, phase plan."');
