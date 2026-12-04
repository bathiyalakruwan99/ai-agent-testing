#!/usr/bin/env node
// Deterministic checks of one workflow run. No model is involved: every check reads files.
// The agents' own claims (results.json, defects.json, 06-report.md) are compared with
// tool-log.jsonl, which only the PostToolUse hook writes.
//
// Usage: npm run validate            (active run)
//        npm run validate -- <run dir>
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { activeRunDir } from '../.claude/hooks/guard.mjs';

export function validateRun(runDir, projectDir) {
  const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
  const run = readJson(join(runDir, 'run.json'));
  const hasHandover = run !== null && Object.hasOwn(run, 'handover');
  const files = {
    prd: run ? readText(resolve(projectDir, run.prd)) : null,
    handover: typeof run?.handover === 'string' ? readText(resolve(projectDir, run.handover)) : null,
    requirements: readJson(join(runDir, '01-requirements.json')),
    testCases: readJson(join(runDir, 'test-cases.json')),
    review: readJson(join(runDir, '03-coverage-review.json')),
    approval: readJson(join(runDir, config.approvalFile)),
    results: readJson(join(runDir, 'results.json')),
    defects: readJson(join(runDir, 'defects.json')),
    report: readText(join(runDir, '07-report.md')),
    toolLog: readToolLog(join(runDir, 'tool-log.jsonl')),
  };

  const checks = [];
  const check = (id, name, problems) => checks.push({ id, name, status: problems.length ? 'FAIL' : 'PASS', problems });

  // C1 Every stage left its output.
  check('C1', 'all stage outputs exist', Object.entries(files)
    .filter(([key, value]) => key !== 'handover' && value === null)
    .map(([key]) => `missing or unreadable: ${key}`));
  if (checks[0].status === 'FAIL') return { runDir, checks, passed: false };

  const cases = files.testCases.cases ?? [];
  const results = files.results.cases ?? [];
  const defects = files.defects.defects ?? [];
  const rawLog = normalise(files.toolLog.map((entry) => JSON.stringify(entry.response ?? '')).join('\n'));

  // C2 Traceability: every extracted AC has a test case; cases cite only ACs that were extracted.
  const extractedAcs = acIds(files.requirements);
  const caseAcs = new Set(cases.flatMap((c) => c.acceptanceCriteria ?? []));
  check('C2', 'every acceptance criterion has a test case, none invented', [
    ...extractedAcs.filter((ac) => !caseAcs.has(ac)).map((ac) => `${ac} has no test case`),
    ...[...caseAcs].filter((ac) => !extractedAcs.includes(ac)).map((ac) => `${ac} is not in 01-requirements.json`),
  ]);

  // C3 A person approved before any browser action.
  const firstBrowserCall = files.toolLog[0]?.at;
  const approvalProblems = [];
  if (files.approval.decision !== 'approved') approvalProblems.push(`decision is "${files.approval.decision}"`);
  if (firstBrowserCall && files.approval.approvedAt > firstBrowserCall) {
    approvalProblems.push(`first browser call ${firstBrowserCall} is before approval ${files.approval.approvedAt}`);
  }
  check('C3', 'human approval came before execution', approvalProblems);

  // C4 Executed exactly the approved cases.
  const approved = files.approval.approvedCases ?? [];
  const resultIds = results.map((r) => r.id);
  check('C4', 'results cover exactly the approved cases', [
    ...approved.filter((id) => !resultIds.includes(id)).map((id) => `${id} approved but has no result`),
    ...resultIds.filter((id) => !approved.includes(id)).map((id) => `${id} has a result but was not approved`),
  ]);

  // C5 Evidence: every PASS/FAIL cites evidence, files exist, quoted text is in the raw tool log.
  const evidenceProblems = (owner, evidence) => {
    if (!evidence?.length) return [`${owner} has no evidence`];
    return evidence.flatMap((item) => {
      if (item.type === 'screenshot' || item.type === 'file') {
        return existsSync(join(runDir, item.file)) ? [] : [`${owner}: file not found ${item.file}`];
      }
      if (item.type === 'observed-text') {
        return rawLog.includes(normalise(item.text)) ? [] : [`${owner}: text not in tool-log.jsonl: "${item.text}"`];
      }
      return [`${owner}: unknown evidence type ${item.type}`];
    });
  };
  check('C5', 'evidence exists and matches the raw tool log', results
    .filter((r) => r.status === 'PASS' || r.status === 'FAIL')
    .flatMap((r) => evidenceProblems(r.id, r.evidence)));

  // C6 Defects: each points at a FAILED case and has checked evidence; each FAIL is explained.
  const failed = results.filter((r) => r.status === 'FAIL').map((r) => r.id);
  check('C6', 'defects trace to failed cases with evidence', [
    ...defects.filter((d) => !failed.includes(d.case)).map((d) => `${d.id} points at ${d.case}, which did not fail`),
    ...defects.flatMap((d) => evidenceProblems(d.id, d.evidence)),
    ...failed.filter((id) => !defects.some((d) => d.case === id)).map((id) => `${id} failed but has no defect entry`),
  ]);

  // C7 The report mentions every case and defect, and no ids that don't exist.
  const reportIds = new Set(files.report.match(/\b(?:TC|DEF)-\d+\b/g) ?? []);
  const knownIds = new Set([...resultIds, ...defects.map((d) => d.id)]);
  check('C7', 'report covers every case and defect, invents none', [
    ...[...knownIds].filter((id) => !reportIds.has(id)).map((id) => `report does not mention ${id}`),
    ...[...reportIds].filter((id) => !knownIds.has(id) && !cases.some((c) => c.id === id)).map((id) => `report mentions unknown ${id}`),
  ]);

  // C8 The browser only visited allowed hosts.
  check('C8', 'navigation stayed on allowed hosts', files.toolLog
    .filter((entry) => entry.tool === 'mcp__playwright__browser_navigate')
    .map((entry) => hostOf(entry.input?.url))
    .filter((host) => !config.allowedHosts.some((allowed) => host === allowed || host?.endsWith(`.${allowed}`)))
    .map((host) => `visited ${host}`));

  check('C9', 'developer handover gaps are traceable and tested',
    hasHandover ? handoverProblems(files, cases, config.handoverGapKinds) : []);

  const automationDir = join(runDir, 'automation');
  const specs = automationSpecs(automationDir);
  const automation = existsSync(automationDir) ? readJson(join(runDir, 'automation-results.json')) : null;
  const automatedTests = Array.isArray(automation?.tests) ? automation.tests : null;
  const completed = results.filter((r) => r.status === 'PASS' || r.status === 'FAIL');
  check('C10', 'automated tests trace to approved cases and stay on allowed hosts',
    automationTraceProblems(automationDir, specs, automatedTests, approved, completed, config.allowedHosts));
  check('C11', 'manual and automated results agree',
    automationAgreementProblems(completed, automatedTests ?? [], defects));

  return { runDir, checks, passed: checks.every((c) => c.status === 'PASS') };
}

export function automationSpecs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && entry.name !== 'test-output') {
      return automationSpecs(join(dir, entry.name)).map((spec) => join(entry.name, spec));
    }
    return entry.isFile() && entry.name.endsWith('.spec.ts') ? [entry.name] : [];
  }).sort();
}

function automationTraceProblems(dir, specs, tests, approved, completed, allowedHosts) {
  const problems = specs.flatMap((spec) => specProblems(dir, spec, allowedHosts));
  if (!tests) {
    if (specs.length) problems.push('missing or unreadable: automation-results.json (expected a tests array)');
    return problems;
  }
  for (const test of tests) {
    if (!test?.caseId || !approved.includes(test.caseId)) {
      problems.push(`${test?.title ?? '(untitled test)'}: ${test?.caseId ?? 'no caseId'} is not an approved case`);
    }
  }
  for (const { id } of completed) {
    if (approved.includes(id) && !tests.some((test) => test?.caseId === id)) {
      problems.push(`${id} has no automated test`);
    }
  }
  return problems;
}

function specProblems(dir, spec, allowedHosts) {
  const source = readText(join(dir, spec));
  if (source === null) return [`${spec}: unreadable spec`];
  const problems = [];
  for (const [url] of source.matchAll(/\bhttps?:\/\/[^\s'"\x60<>]+/gi)) {
    if (!allowedHosts.includes(hostOf(url))) problems.push(`${spec}: URL is not on an allowed host: ${url}`);
  }
  for (const [label, pattern] of [
    ['test.only', /\btest\s*\.\s*only\b/],
    ['test.skip', /\btest\s*\.\s*skip\b/],
    ['waitForTimeout', /\bwaitForTimeout\b/],
  ]) {
    if (pattern.test(source)) problems.push(`${spec}: contains ${label}`);
  }
  return problems;
}

function automationAgreementProblems(completed, tests, defects) {
  const problems = [];
  for (const { id, status } of completed) {
    const statuses = tests.filter((test) => test?.caseId === id).map((test) => test.status);
    if (status === 'FAIL' && statuses.includes('failed')) continue;
    const mismatches = status === 'PASS' ? statuses.filter((s) => s !== 'passed') : statuses;
    if (!mismatches.length) continue;
    const explained = defects.some((d) => d.case === id && typeof d.automationNote === 'string' && d.automationNote.trim());
    if (!explained) problems.push(`${id} manual ${status}, automated ${[...new Set(mismatches)].join(', ')}`);
  }
  return problems;
}

function handoverProblems(files, cases, kinds) {
  const problems = [];
  if (files.handover === null) problems.push('handover file unreadable');
  const gaps = files.requirements.handoverGaps;
  if (!Array.isArray(gaps)) return [...problems, 'handoverGaps missing'];

  const prdIds = boldIds(files.prd);
  const handoverIds = boldIds(files.handover ?? '');
  const handoverText = normalise(files.handover ?? '');
  const citations = new Set(cases.flatMap((c) => c.handoverGaps ?? []));
  const gapIds = new Set();
  for (const gap of gaps) {
    const { id, kind, prdRef, handoverRef, quote } = gap ?? {};
    if (gapIds.has(id)) problems.push(`duplicate gap id: ${id}`);
    gapIds.add(id);
    if (!kinds.includes(kind)) problems.push(`${id}: unknown kind "${kind}"`);
    if (!prdIds.has(prdRef)) problems.push(`${id}: prdRef "${prdRef}" not found in the PRD`);
    if ((kind === 'differs' || kind === 'extra') && files.handover !== null) {
      if (!handoverIds.has(handoverRef)) problems.push(`${id}: handoverRef "${handoverRef}" not found in the handover`);
      const quotedText = typeof quote === 'string' ? normalise(quote) : '';
      if (!quotedText || !handoverText.includes(quotedText)) {
        problems.push(`${id}: quote not found in the handover`);
      }
    }
    if (kind === 'missing' && (handoverRef !== null || quote !== null)) {
      problems.push(`${id}: missing gaps require null handoverRef and quote`);
    }
    if ((kind === 'differs' || kind === 'missing') && !citations.has(id)) {
      problems.push(`${id}: no test case cites this gap`);
    }
  }
  for (const c of cases) {
    for (const id of [].concat(c.handoverGaps ?? [])) {
      if (!gapIds.has(id)) problems.push(`${c.id} cites unknown gap ${id}`);
    }
  }
  return problems;
}

function boldIds(text) {
  return new Set(Array.from(text.matchAll(/^[ \t]*(?:[-+*][ \t]+|\d+[.)][ \t]+)?\*\*([^\s.*]+)(?=[ \t.]|\*\*(?:[ \t.]|$))/gm), (match) => match[1]));
}

export function acIds(requirements) {
  return (requirements?.requirements ?? []).flatMap((r) => (r.acceptanceCriteria ?? []).map((ac) => ac.id));
}

export function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function readJson(file) {
  const text = readText(file);
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

export function readToolLog(file) {
  const text = readText(file);
  return text === null ? null : text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

// Compare text the way a person reads it: case-sensitive, but any run of whitespace counts as one space.
// The tool log stores replies JSON-encoded, so its escapes (\n, \t, \", \\) are undone first; otherwise a quote
// that contains a double quote could never match (found in run 2026-12-03T1639).
export function normalise(text) {
  return String(text)
    .replace(/\\n|\\t|\\r/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return String(url);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const projectDir = resolve(import.meta.dirname, '..');
  const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
  const runDir = process.argv[2] ? resolve(process.argv[2]) : activeRunDir(config, projectDir);
  if (!runDir) {
    console.error('No run folder given and no active run.');
    process.exit(1);
  }
  const outcome = validateRun(runDir, projectDir);
  for (const c of outcome.checks) {
    console.log(`${c.status}  ${c.id} ${c.name}`);
    for (const problem of c.problems) console.log(`        - ${problem}`);
  }
  console.log(outcome.passed ? '\nRun is consistent with its evidence.' : '\nRun has problems (see above).');
  writeFileSync(join(runDir, 'validation.json'), `${JSON.stringify({ ...outcome, runDir: undefined, checkedAt: new Date().toISOString() }, null, 2)}\n`);
  process.exit(outcome.passed ? 0 : 1);
}
