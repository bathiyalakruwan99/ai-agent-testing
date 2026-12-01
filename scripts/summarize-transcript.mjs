#!/usr/bin/env node
// Short summary of one or more session transcripts: who ran, on which model, which tools, what was blocked, cost.
// Usage: node scripts/summarize-transcript.mjs <transcript.jsonl> [...]
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseTranscript } from './transcript.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: node scripts/summarize-transcript.mjs <transcript.jsonl> [...]');
  process.exit(1);
}

const summary = {};
for (const file of files) {
  const parsed = parseTranscript(readFileSync(file, 'utf8').split('\n'));
  summary[basename(file)] = {
    sessions: parsed.sessions.map((s) => ({
      owner: s.owner,
      models: s.models,
      toolCalls: countBy(s.calls.map((c) => c.tool)),
      blockedByGuard: s.calls.filter((c) => c.blocked).map((c) => `${c.tool}: ${c.blockReason}`),
    })),
    permissionDenials: parsed.permissionDenials.map((d) => d.tool),
    ...parsed.result,
  };
}
console.log(JSON.stringify(summary, null, 2));

function countBy(items) {
  return items.reduce((counts, item) => ({ ...counts, [item]: (counts[item] ?? 0) + 1 }), {});
}
