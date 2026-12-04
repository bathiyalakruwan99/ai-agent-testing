#!/usr/bin/env node
// Copies a finished run into examples/<run id>/ for publishing, with local details removed:
// absolute paths of this machine become <repo> / <home>, tool stderr logs and Playwright traces are left out
// (traces embed local paths), failure screenshots are kept. Prints what it skipped and any path it could not clean.
// Usage: npm run export-run -- <run dir> [--home <home dir>]
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, resolve, relative, extname, basename, sep } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';

const projectDir = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({ allowPositionals: true, options: { home: { type: 'string' } } });
if (positionals.length !== 1) {
  console.error('Usage: npm run export-run -- <run dir> [--home <home dir>]');
  process.exit(2);
}
const runDir = resolve(positionals[0]);
const target = join(projectDir, 'examples', basename(runDir));
const home = values.home ?? homedir();
const textTypes = new Set(['.json', '.jsonl', '.md', '.txt', '.ts', '.log']);

// Every spelling of a local path that can appear in JSON or Markdown: back slashes, escaped back slashes, forward slashes.
function spellings(path) {
  const forward = path.split(sep).join('/');
  const back = path.split('/').join('\\');
  return [back.replaceAll('\\', '\\\\'), back, forward].filter((s, i, all) => all.indexOf(s) === i);
}
const replacements = [
  ...spellings(projectDir).map((s) => [s, '<repo>']),
  ...spellings(home).map((s) => [s, '<home>']),
];
// The repository path on Windows also shows up with a lower-case drive letter.
for (const [from, to] of [...replacements]) replacements.push([from.replace(/^([A-Z]):/, (m, d) => `${d.toLowerCase()}:`), to]);

function skip(rel) {
  if (/\.stderr\.txt$/.test(rel)) return 'tool stderr log';
  if (rel.endsWith('.zip')) return 'Playwright trace (embeds local paths)';
  if (rel.includes('test-output') && extname(rel) !== '.png') return 'Playwright test output';
  return null;
}

rmSync(target, { recursive: true, force: true });
const skipped = [];
const leftovers = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const rel = relative(runDir, path).split(sep).join('/');
    if (statSync(path).isDirectory()) { walk(path); continue; }
    const why = skip(rel);
    if (why) { skipped.push(`${rel} (${why})`); continue; }
    const out = join(target, rel);
    mkdirSync(join(out, '..'), { recursive: true });
    if (!textTypes.has(extname(path))) { copyFileSync(path, out); continue; }
    let text = readFileSync(path, 'utf8');
    for (const [from, to] of replacements) text = text.replaceAll(from, to);
    const userName = basename(home);
    if (text.includes(`\\${userName}\\`) || text.includes(`/${userName}/`)) leftovers.push(rel);
    writeFileSync(out, text);
  }
}
walk(runDir);
console.log(`Exported to ${relative(projectDir, target)}`);
console.log(`Skipped ${skipped.length} file(s):`);
for (const line of skipped) console.log(`  - ${line}`);
if (leftovers.length) {
  console.log('Local path fragments still present (check by hand):');
  for (const rel of leftovers) console.log(`  - ${rel}`);
  process.exitCode = 1;
}
