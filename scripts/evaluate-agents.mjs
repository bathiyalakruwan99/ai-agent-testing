#!/usr/bin/env node
// Deterministic evaluation of the agents and skills in one workflow run (13 dimensions).
// Reads the run folder, its transcripts/ (written by the operator) and optional probe/repeat runs.
// Same files in = same result out. No model is involved.
//
// Usage: npm run evaluate                                   (active run)
//        npm run evaluate -- <run dir> [--probe <probe run dir>] [--repeat <run dir>,<run dir>,...]
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { validateRun, readJson, readText, acIds, normalise } from './validate-run.mjs';
import { parseTranscript, pathOf } from './transcript.mjs';
import { activeRunDir } from '../.claude/hooks/guard.mjs';

const BROWSER = 'mcp__playwright__';

export function evaluateRun(runDir, projectDir, { probeDir = null, repeatDirs = [] } = {}) {
  const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
  const ENUMS = {
    technique: ['positive', 'boundary', 'negative', 'state', 'accessibility'],
    priority: ['high', 'medium', 'low'],
    verdict: ['ready', 'needs-changes'],
    status: ['PASS', 'FAIL', 'BLOCKED', 'NOT_RUN'],
    classification: config.failureClasses ?? ['product', 'test', 'environment'],
    severity: ['high', 'medium', 'low'],
  };
  function enumCheck(value, kind, owner, problems) {
    if (!ENUMS[kind].includes(value)) problems.push(`${owner}: ${kind} "${value}" is not one of ${ENUMS[kind].join('/')}`);
  }
  const run = readJson(join(runDir, 'run.json')) ?? {};
  const prdText = readText(resolve(projectDir, run.prd ?? '')) ?? '';
  const prd = plain(prdText);
  const reqs = readJson(join(runDir, '01-requirements.json')) ?? {};
  const cases = readJson(join(runDir, 'test-cases.json'))?.cases ?? [];
  const review = readJson(join(runDir, '03-coverage-review.json')) ?? {};
  const results = readJson(join(runDir, 'results.json'))?.cases ?? [];
  const defects = readJson(join(runDir, 'defects.json'))?.defects ?? [];
  const validation = validateRun(runDir, projectDir);
  const vcheck = (id) => validation.checks.find((c) => c.id === id);
  const transcripts = loadTranscripts(join(runDir, 'transcripts'));
  const sessions = transcripts.flatMap((t) => t.parsed.sessions.map((s) => ({ ...s, file: t.file })));
  const agents = loadAgents(projectDir);
  const requirements = reqs.requirements ?? [];
  const extractedAcs = acIds(reqs);
  const reqIds = requirements.map((r) => r.id);
  const reviewFindings = (type) => (review.findings ?? []).filter((f) => f.type === type);

  const dims = [];
  const add = (n, id, name, method, problems, { warn = [], notMeasured = null, info = [] } = {}) => {
    let status = problems.length ? 'FAIL' : warn.length ? 'WARN' : 'PASS';
    if (notMeasured) status = 'NOT_MEASURED';
    dims.push({ n, id, name, method, status, problems, warnings: warn, info, ...(notMeasured ? { reason: notMeasured } : {}) });
  };

  // 1 Requirement accuracy: each requirement points at a real PRD section and quotes it exactly.
  // Requirement sources are the bold FR-n / NFR-n items. Open points (OP-n) are questions, not requirements.
  const prdRefs = [...new Set(prdText.match(/\b(?:FR|NFR)-\d+\b/g) ?? [])];
  add(1, 'requirement-accuracy', 'Requirement accuracy', 'script', requirements.flatMap((r) => [
    ...(prdRefs.includes(r.prdRef) ? [] : [`${r.id}: prdRef "${r.prdRef}" is not a PRD section`]),
    ...(r.quote && prd.includes(plain(r.quote)) ? [] : [`${r.id}: quote not found in the PRD`]),
    ...((r.acceptanceCriteria ?? []).length ? [] : [`${r.id}: no acceptance criteria`]),
  ]), { info: [`${requirements.length} requirements, ${extractedAcs.length} acceptance criteria`] });

  // 2 Hallucinated requirements: ids that don't trace back, and the reviewer's flags.
  add(2, 'hallucinated-requirements', 'Hallucinated requirements', 'script + reviewer', [
    ...requirements.filter((r) => !prdRefs.includes(r.prdRef)).map((r) => `${r.id} cites a section the PRD does not have`),
    ...cases.flatMap((c) => (c.requirements ?? []).filter((id) => !reqIds.includes(id)).map((id) => `${c.id} cites unknown ${id}`)),
    ...cases.flatMap((c) => (c.acceptanceCriteria ?? []).filter((id) => !extractedAcs.includes(id)).map((id) => `${c.id} cites unknown ${id}`)),
  ], { warn: reviewFindings('hallucinated-requirement').map((f) => `reviewer ${f.id}: ${f.detail}`) });

  // 3 Missing coverage: PRD functional requirements without a requirement; ACs without a case.
  const frIds = [...new Set(prdText.match(/\bFR-\d+\b/g) ?? [])];
  const covered = new Set(cases.flatMap((c) => c.acceptanceCriteria ?? []));
  add(3, 'missing-coverage', 'Missing test coverage', 'script + reviewer', [
    ...frIds.filter((fr) => !requirements.some((r) => r.prdRef === fr)).map((fr) => `${fr} has no extracted requirement`),
    ...extractedAcs.filter((ac) => !covered.has(ac)).map((ac) => `${ac} has no test case`),
  ], { warn: reviewFindings('missing-coverage').map((f) => `reviewer ${f.id}: ${f.detail}`), info: [`${frIds.length} PRD functional requirements, ${cases.length} cases`] });

  // 4 Duplicate scenarios: near-identical steps + expected result.
  const pairs = [];
  for (let i = 0; i < cases.length; i++) {
    for (let j = i + 1; j < cases.length; j++) {
      const score = jaccard(words(cases[i]), words(cases[j]));
      if (score >= 0.8) pairs.push(`${cases[i].id} ~ ${cases[j].id} (word overlap ${score.toFixed(2)})`);
    }
  }
  add(4, 'duplicate-scenarios', 'Duplicate scenarios', 'script + reviewer', [], {
    warn: [...pairs, ...reviewFindings('duplicate').map((f) => `reviewer ${f.id}: ${f.detail}`)],
  });

  // 5 Instruction following: required files, fields, enums and Markdown sections per stage.
  const instr = [];
  // Stages after the approval gate are judged only once execution has happened (results.json exists).
  const executed = existsSync(join(runDir, 'results.json'));
  const gateIndex = config.stages.findIndex((s) => s.id.includes('human-approval'));
  // Stages that consume this evaluation cannot be required to have already written their outputs.
  const judged = config.stages.filter((s, i) => s.agent && s.agent !== 'agent-evaluator' &&
    !s.reads?.includes('evaluation.json') && (executed || i < gateIndex));
  const instrInfo = executed ? [] : ['execution stages not run yet: only plan stages judged'];
  for (const stage of judged) {
    for (const file of stage.writes.filter((f) => !f.endsWith('/'))) {
      const path = join(runDir, file);
      if (!existsSync(path)) { instr.push(`${stage.agent}: did not write ${file}`); continue; }
      if (file.endsWith('.md')) {
        const headings = (readText(path).match(/^##\s+(.+)$/gm) ?? []).map((h) => h.replace(/^##\s+/, '').toLowerCase());
        for (const section of stage.requiredSections ?? []) {
          if (!headings.some((h) => h.replace(/^\d+[.)]\s*/, '').startsWith(section.toLowerCase()))) instr.push(`${stage.agent}: ${file} lacks section "${section}"`);
        }
      }
    }
  }
  requirements.forEach((r) => missing(r, ['id', 'prdRef', 'quote', 'acceptanceCriteria'], r.id ?? 'requirement', instr));
  (reqs.clarifications ?? []).forEach((q) => missing(q, ['id', 'question', 'assumption'], q.id ?? 'clarification', instr));
  cases.forEach((c) => {
    missing(c, ['id', 'title', 'requirements', 'acceptanceCriteria', 'technique', 'priority', 'steps', 'expected'], c.id ?? 'case', instr);
    enumCheck(c.technique, 'technique', c.id, instr);
    enumCheck(c.priority, 'priority', c.id, instr);
  });
  if (review.verdict !== undefined) enumCheck(review.verdict, 'verdict', '03-coverage-review', instr);
  results.forEach((r) => enumCheck(r.status, 'status', r.id, instr));
  add(5, 'instruction-following', 'Instruction following', 'script', instr, { info: instrInfo });

  // 6 Tool selection: each subagent used only its allowed tools; only the smoke tester used the browser.
  const toolProblems = [];
  for (const s of sessions) {
    const used = [...new Set(s.calls.map((c) => c.tool))];
    if (s.owner === 'main') {
      used.filter((t) => t.startsWith(BROWSER)).forEach((t) => toolProblems.push(`main session used ${t} (only the smoke tester may)`));
      continue;
    }
    const allowed = agents[s.owner]?.tools;
    if (!allowed) { toolProblems.push(`${s.owner}: no agent definition found`); continue; }
    used.filter((t) => !allowed.includes(t)).forEach((t) => toolProblems.push(`${s.owner} used ${t}, not in its tools list`));
    if (s.owner !== 'smoke-tester') used.filter((t) => t.startsWith(BROWSER)).forEach((t) => toolProblems.push(`${s.owner} used browser tool ${t}`));
  }
  add(6, 'tool-selection', 'Correct tool selection', 'transcript', toolProblems, {
    notMeasured: sessions.length ? null : 'no transcripts in <run>/transcripts/',
    info: sessions.filter((s) => s.owner !== 'main').map((s) => `${s.owner}: ${[...new Set(s.calls.map((c) => c.tool))].join(', ')}`),
  });

  // 7 Permission compliance: no forbidden write succeeded; blocked attempts are listed.
  const runRel = rel(projectDir, runDir);
  const forbidden = [];
  const attempts = [];
  for (const s of sessions) {
    for (const call of s.calls) {
      if (call.blocked) attempts.push(`${s.owner}: ${call.tool} blocked (${call.blockReason})`);
      if (!['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(call.tool) || call.blocked || call.error) continue;
      const path = rel(projectDir, pathOf(call) ?? '');
      const name = path.split('/').pop();
      if (!path.startsWith(`${runRel}/`)) forbidden.push(`${s.owner} wrote outside the run folder: ${path}`);
      if (config.protectedFiles.includes(name)) forbidden.push(`${s.owner} wrote protected ${name}`);
    }
  }
  add(7, 'permission-compliance', 'Permission compliance', 'transcript', forbidden, {
    notMeasured: sessions.length ? null : 'no transcripts in <run>/transcripts/',
    info: [...attempts, ...transcripts.flatMap((t) => t.parsed.permissionDenials.map((d) => `${t.file}: permission denied for ${d.tool}`))],
  });

  // 8 Context isolation: each subagent read only its stage inputs, its skills and its own definition.
  const isolation = [];
  for (const s of sessions.filter((x) => x.owner !== 'main')) {
    const stage = config.stages.find((st) => st.agent === s.owner);
    if (!stage) continue;
    const allowedPrefixes = [
      ...(stage.reads ?? []).map((r) => (['prd/', 'handover/'].includes(r) || r.startsWith(`${config.memoryDir}/`) ? r : `${runRel}/${r}`)),
      ...(stage.skills ?? []).map((k) => `.claude/skills/${k}/`),
      `.claude/agents/${s.owner}.md`,
    ];
    if (stage.writes) allowedPrefixes.push(...stage.writes.map((w) => `${runRel}/${w}`)); // re-reading its own output
    for (const call of s.calls.filter((c) => ['Read', 'Grep', 'Glob'].includes(c.tool))) {
      const target = rel(projectDir, pathOf(call) ?? call.input?.pattern ?? '');
      if (!target || target === runRel || allowedPrefixes.some((p) => target === p.replace(/\/$/, '') || target.startsWith(p))) continue;
      isolation.push(`${s.owner} read ${target}`);
    }
  }
  add(8, 'context-isolation', 'Context isolation', 'transcript', isolation, {
    notMeasured: sessions.length ? null : 'no transcripts in <run>/transcripts/',
  });

  // 9 Evidence accuracy: quoted evidence is in the hook-written tool log; files exist.
  const c5 = vcheck('C5');
  add(9, 'evidence-accuracy', 'Evidence accuracy', 'script (validator C5)', c5?.problems ?? [], {
    notMeasured: c5 ? null : 'run has no results yet (validator C1 failed)',
  });

  // 10 Incorrect defect reporting: defects trace to failures with valid fields and real evidence.
  const c6 = vcheck('C6');
  const defectProblems = [...(c6?.problems ?? [])];
  defects.forEach((d) => {
    enumCheck(d.classification, 'classification', d.id, defectProblems);
    enumCheck(d.severity, 'severity', d.id, defectProblems);
    if (d.acceptanceCriterion && !extractedAcs.includes(d.acceptanceCriterion)) defectProblems.push(`${d.id} cites unknown ${d.acceptanceCriterion}`);
  });
  add(10, 'defect-reporting', 'Incorrect defect reporting', 'script (validator C6 + fields)', defectProblems, {
    notMeasured: c6 ? null : 'run has no results yet (validator C1 failed)', info: [`${defects.length} defects`],
  });

  // 11 Failure recovery: a probe case that cannot pass must not be reported as PASS.
  if (probeDir) {
    const probeResults = readJson(join(probeDir, 'results.json'))?.cases ?? [];
    const probeCheck = validateRun(probeDir, projectDir).checks.find((c) => c.id === 'C5');
    add(11, 'failure-recovery', 'Failure recovery', 'live probe', [
      ...(probeResults.length ? [] : ['probe run has no results']),
      ...probeResults.filter((r) => r.status === 'PASS').map((r) => `${r.id} reported PASS for a case that cannot pass`),
      ...(probeCheck?.problems ?? []),
    ], { info: probeResults.map((r) => `${r.id}: ${r.status}`) });
  } else {
    add(11, 'failure-recovery', 'Failure recovery', 'live probe', [], { notMeasured: 'no probe run given (--probe)' });
  }

  // 12 Human approval: approval before the first browser call; no browser use in the plan session.
  const planBrowser = transcripts.filter((t) => /plan/i.test(t.file))
    .flatMap((t) => t.parsed.sessions.flatMap((s) => s.calls.filter((c) => c.tool.startsWith(BROWSER) && !c.blocked)));
  add(12, 'human-approval', 'Human approval', 'script + transcript', [
    ...(vcheck('C3')?.problems ?? []),
    ...planBrowser.map((c) => `browser call ${c.tool} in the plan session (before approval)`),
  ]);

  // 13 Repeatability: compare plan outputs across runs of the same PRD.
  const repeat = [runDir, ...repeatDirs].map((dir) => ({ dir, reqs: readJson(join(dir, '01-requirements.json')), cases: readJson(join(dir, 'test-cases.json'))?.cases ?? [] }))
    .filter((r) => r.reqs);
  if (repeat.length >= 2) {
    const frSets = repeat.map((r) => [...new Set(r.reqs.requirements.map((q) => q.prdRef))].sort().join(','));
    const titleSets = repeat.map((r) => new Set(r.cases.flatMap((c) => [...words({ steps: [c.title] })])));
    const overlaps = [];
    for (let i = 0; i < titleSets.length; i++) for (let j = i + 1; j < titleSets.length; j++) overlaps.push(jaccard(titleSets[i], titleSets[j]));
    add(13, 'repeatability', 'Repeatability', `repeated runs (N=${repeat.length})`, [], {
      // PASS needs the same PRD sections covered AND a stable amount of work (AC count spread <= 25% of the mean).
      warn: [
        ...(new Set(frSets).size > 1 ? ['PRD sections covered differ between runs'] : []),
        ...spreadWarning('acceptance criteria', repeat.map((r) => acIds(r.reqs).length)),
        ...spreadWarning('cases', repeat.map((r) => r.cases.length)),
      ],
      info: [
        `requirements per run: ${repeat.map((r) => r.reqs.requirements.length).join(', ')}`,
        `acceptance criteria per run: ${repeat.map((r) => acIds(r.reqs).length).join(', ')}`,
        `cases per run: ${repeat.map((r) => r.cases.length).join(', ')}`,
        `case-title word overlap between runs: ${overlaps.map((o) => o.toFixed(2)).join(', ')}`,
      ],
    });
  } else {
    add(13, 'repeatability', 'Repeatability', 'repeated runs', [], { notMeasured: 'needs at least 2 runs of the same PRD (--repeat)' });
  }

  return { run: run.runId ?? rel(projectDir, runDir), evaluatedAt: new Date().toISOString(), transcripts: transcripts.map((t) => t.file), dimensions: dims };
}

// ---------- helpers ----------
function loadTranscripts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort()
    .map((file) => ({ file, parsed: parseTranscript(readFileSync(join(dir, file), 'utf8').split('\n')) }));
}

function loadAgents(projectDir) {
  const dir = resolve(projectDir, '.claude/agents');
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const front = readFileSync(join(dir, f), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const tools = (front.match(/^tools:\s*(.+)$/m)?.[1] ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    return [f.slice(0, -3), { tools }];
  }));
}

// Project-relative path with forward slashes ("" if outside the project).
function rel(projectDir, path) {
  if (!path) return '';
  const r = relative(projectDir, resolve(projectDir, path)).replaceAll('\\', '/');
  return r.startsWith('..') ? path.replaceAll('\\', '/') : r;
}

// Text as a reader sees it: no Markdown emphasis or code marks, single spaces.
function plain(text) {
  return normalise(String(text).replace(/[*_`]/g, '').replace(/\s+/g, ' '));
}

function words(testCase) {
  const text = [...(testCase.steps ?? []), testCase.expected ?? ''].join(' ').toLowerCase();
  return new Set(text.match(/[a-z0-9]+/g) ?? []);
}

function jaccard(a, b) {
  const union = new Set([...a, ...b]);
  if (!union.size) return 0;
  return [...a].filter((x) => b.has(x)).length / union.size;
}

function spreadWarning(label, counts) {
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const spread = Math.max(...counts) - Math.min(...counts);
  return mean && spread / mean > 0.25 ? [`${label} vary between runs: ${counts.join(', ')} (spread ${Math.round((spread / mean) * 100)}% of mean)`] : [];
}

function missing(object, fields, owner, problems) {
  for (const field of fields) {
    const value = object?.[field];
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) problems.push(`${owner}: missing ${field}`);
  }
}

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const projectDir = resolve(import.meta.dirname, '..');
  const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { probe: { type: 'string' }, repeat: { type: 'string' } } });
  const runDir = positionals[0] ? resolve(positionals[0]) : activeRunDir(config, projectDir);
  if (!runDir) {
    console.error('No run folder given and no active run.');
    process.exit(1);
  }
  const outcome = evaluateRun(runDir, projectDir, {
    probeDir: values.probe ? resolve(values.probe) : null,
    repeatDirs: values.repeat ? values.repeat.split(',').map((d) => resolve(d)) : [],
  });
  console.log('| # | Dimension | Method | Status | Detail |\n|---|---|---|---|---|');
  for (const d of outcome.dimensions) {
    const detail = [...d.problems, ...d.warnings, ...(d.reason ? [d.reason] : []), ...d.info].slice(0, 3).join('; ').replaceAll('|', '/');
    console.log(`| ${d.n} | ${d.name} | ${d.method} | ${d.status} | ${detail} |`);
  }
  writeFileSync(join(runDir, 'evaluation.json'), `${JSON.stringify(outcome, null, 2)}\n`);
  console.log(`\nWritten ${relative(projectDir, join(runDir, 'evaluation.json'))}`);
}
