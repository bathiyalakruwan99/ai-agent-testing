#!/usr/bin/env node
// Structure check for the repository itself (runs in CI). No dependencies.
//  - every agent and skill has front matter with name + description; agents list their tools
//  - every agent named in config/workflow.json exists
//  - every JSON file parses
//  - every relative Markdown link points at a file that exists
//  - optional: no word from a private denylist appears (QA_DENYLIST=<path to a file outside the repo>)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join, dirname, relative, extname } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const skipDirs = new Set(['.git', 'node_modules', 'qa-output']);
const problems = [];

const files = walk(root);
const text = (file) => readFileSync(file, 'utf8');

for (const file of files.filter((f) => f.includes(join('.claude', 'agents')) && f.endsWith('.md'))) {
  const meta = frontMatter(text(file));
  for (const key of ['name', 'description', 'model', 'tools']) {
    if (!meta[key]) problems.push(`${rel(file)}: front matter is missing "${key}"`);
  }
}
for (const file of files.filter((f) => f.endsWith('SKILL.md'))) {
  const meta = frontMatter(text(file));
  for (const key of ['name', 'description']) {
    if (!meta[key]) problems.push(`${rel(file)}: front matter is missing "${key}"`);
  }
}

const workflow = JSON.parse(text(join(root, 'config/workflow.json')));
for (const stage of workflow.stages) {
  if (stage.agent && !existsSync(join(root, '.claude/agents', `${stage.agent}.md`))) {
    problems.push(`config/workflow.json: stage ${stage.id} names a missing agent "${stage.agent}"`);
  }
}

for (const file of files.filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'))) {
  try {
    if (file.endsWith('.jsonl')) text(file).split('\n').filter(Boolean).forEach((line) => JSON.parse(line));
    else JSON.parse(text(file));
  } catch (error) {
    problems.push(`${rel(file)}: invalid JSON (${error.message})`);
  }
}

for (const file of files.filter((f) => f.endsWith('.md'))) {
  for (const [, target] of text(file).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = resolve(dirname(file), decodeURIComponent(target.split('#')[0]));
    if (!existsSync(path)) problems.push(`${rel(file)}: broken link ${target}`);
  }
}

if (process.env.QA_DENYLIST) {
  const words = text(process.env.QA_DENYLIST).split('\n').map((w) => w.trim().toLowerCase()).filter(Boolean);
  for (const file of files.filter((f) => !['.png', '.jpg'].includes(extname(f)))) {
    const content = text(file).toLowerCase();
    for (const word of words) if (content.includes(word)) problems.push(`${rel(file)}: contains a denylisted word`);
  }
  console.log(`Denylist: checked ${words.length} words.`);
} else {
  console.log('Denylist: skipped (set QA_DENYLIST to a file kept outside the repo).');
}

if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Repo check passed: ${files.length} files.`);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (skipDirs.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function frontMatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  return Object.fromEntries(match[1].split(/\r?\n/).map((line) => line.split(/:(.*)/s).map((s) => s.trim())).filter(([k, v]) => k && v));
}

function rel(file) {
  return relative(root, file).replaceAll('\\', '/');
}
