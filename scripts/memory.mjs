#!/usr/bin/env node
// Human review of run-local memory proposals. Listing only reads files.
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { activeRunDir } from '../.claude/hooks/guard.mjs';
import { normalise, readJson } from './validate-run.mjs';

const proposalsFile = '10-memory-proposals.json';
const acceptedFile = '10-memory-accepted.json';

function main([action = 'list', ...args]) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { run: { type: 'string' }, by: { type: 'string' }, note: { type: 'string' } },
  });
  const [target] = positionals;
  const acceptedBy = values.by?.trim();
  const note = values.note?.trim();
  if (!['list', 'accept', 'reject'].includes(action) || positionals.length > 1) {
    throw new Error('Usage: memory list [run] | accept <ids|all> [--run <run dir>] --by <name> | reject <ids|all> --by <name> --note <reason>');
  }
  if (action !== 'list') {
    if (!acceptedBy || /[\r\n]/.test(acceptedBy)) throw new Error('--by requires a name on one line.');
    if (!target?.trim()) throw new Error('Choose ids as a comma-separated list or use all.');
    if (action === 'reject' && !note) throw new Error('--note is required to reject proposals.');
  }

  const projectDir = resolve(import.meta.dirname, '..');
  const config = JSON.parse(readFileSync(join(projectDir, 'config/workflow.json'), 'utf8'));
  const runPath = values.run ?? (action === 'list' ? target : undefined);
  const runDir = runPath ? resolve(runPath) : activeRunDir(config, projectDir);
  if (!runDir) throw new Error('No run folder given and no active run.');
  const proposals = readJson(join(runDir, proposalsFile))?.proposals;
  if (!Array.isArray(proposals)) throw new Error(`${proposalsFile} is missing or invalid in ${runDir}.`);

  const runRoot = realpathSync(runDir);
  if (action === 'list') {
    if (!proposals.length) console.log('No memory proposals.');
    for (const proposal of proposals) {
      const problem = evidenceProblem(proposal?.evidence, runRoot);
      const gate = proposal?.topic === 'product-behaviour' ? productGateProblem(runDir, config) : null;
      console.log(`${proposal?.id ?? '(missing id)'} [${proposal?.topic ?? '(missing topic)'}] ${proposal?.title ?? '(missing title)'}`);
      console.log(`  Text: ${proposal?.text ?? '(missing text)'}`);
      console.log(`  Confidence: ${proposal?.confidence ?? '(missing)'}`);
      for (const item of proposal?.evidence ?? []) console.log(`  Evidence: ${item?.file}${item?.quote ? ` "${item.quote}"` : ''}`);
      console.log(`  Check: ${problem ?? gate ?? 'OK'}`);
    }
    return;
  }

  const memoryDir = resolve(projectDir, config.memoryDir);
  const runId = readJson(join(runDir, 'run.json'))?.runId ?? basename(runDir);
  const acceptedAt = new Date().toISOString();
  const decision = { acceptedBy, acceptedAt, accepted: [], refused: [] };
  const byId = new Map(proposals.filter((p) => p?.id).map((p) => [p.id, p]));
  const ids = target === 'all' ? byId.keys() : new Set(target.split(',').map((id) => id.trim()));
  for (const id of ids) {
    const proposal = byId.get(id);
    const reason = !proposal ? 'Unknown proposal id' : action === 'reject' ? note : proposalProblem(proposal, config, runRoot, runDir);
    if (reason) {
      decision.refused.push({ id, reason });
      console.log(`${id}: Refused — ${reason}`);
      continue;
    }

    const topicFile = join(memoryDir, `${proposal.topic}.md`);
    const exists = existsSync(topicFile);
    if (exists && entryTitles(readFileSync(topicFile, 'utf8')).includes(proposal.title.trim())) {
      console.log(`${id}: Skipped — duplicate title in ${proposal.topic}`);
      continue;
    }
    mkdirSync(memoryDir, { recursive: true });
    const topicTitle = proposal.topic.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase());
    const evidenceFiles = [...new Set(proposal.evidence.map(({ file }) => file))].join(', ');
    const source = `Source: run ${runId}, ${evidenceFiles}; accepted by ${acceptedBy} on ${acceptedAt.slice(0, 10)}; ${proposal.confidence}`;
    const heading = exists ? '\n' : `# ${topicTitle}\n`;
    appendFileSync(topicFile, `${heading}\n### ${proposal.title.trim()}\n\n${proposal.text.trim()}\n\n${source}\n`);
    decision.accepted.push(id);
    console.log(`${id}: Accepted`);
  }

  if (action === 'accept' && existsSync(memoryDir)) writeIndex(memoryDir, config.memoryTopics);
  // Keep every decision: a later accept or reject must not erase an earlier one.
  const history = readJson(join(runDir, acceptedFile))?.decisions ?? [];
  writeFileSync(join(runDir, acceptedFile), `${JSON.stringify({ decisions: [...history, { action, ...decision, note: note ?? null }] }, null, 2)}\n`);
}

// Product facts are durable claims about the product: only from a run a person approved and whose evidence
// checks (C5 evidence, C6 defects) passed.
function productGateProblem(runDir, config) {
  if (readJson(join(runDir, config.approvalFile))?.decision !== 'approved') return 'Product behaviour needs an approved run';
  const checks = readJson(join(runDir, 'validation.json'))?.checks ?? [];
  const failed = ['C5', 'C6'].filter((id) => checks.find((c) => c.id === id)?.status !== 'PASS');
  return failed.length ? `Product behaviour needs validation ${failed.join(' and ')} to pass` : null;
}

function proposalProblem(proposal, config, runRoot, runDir) {
  if (proposal.topic === 'product-behaviour') {
    const gate = productGateProblem(runDir, config);
    if (gate) return gate;
  }
  if (!config.memoryTopics.includes(proposal.topic)) return `Unknown topic: ${proposal.topic}`;
  if (typeof proposal.title !== 'string' || !proposal.title.trim() || /[\r\n]/.test(proposal.title)) return 'Title must be on one line';
  if (typeof proposal.text !== 'string' || !proposal.text.trim()) return 'Missing proposal text';
  if (!['observed-once', 'repeated'].includes(proposal.confidence)) return 'Invalid confidence';
  return evidenceProblem(proposal.evidence, runRoot);
}

function evidenceProblem(evidence, runRoot) {
  if (!Array.isArray(evidence) || !evidence.length) return 'No evidence files supplied';
  for (const item of evidence) {
    const file = item?.file;
    if (typeof file !== 'string' || !file.trim() || isAbsolute(file)) return 'Evidence requires a run-relative file path';
    const evidencePath = resolve(runRoot, file);
    if (!insideRun(runRoot, evidencePath)) return `Evidence file is outside the run folder: ${file}`;
    try {
      const actualPath = realpathSync(evidencePath);
      if (!insideRun(runRoot, actualPath)) return `Evidence file is outside the run folder: ${file}`;
      if (!statSync(actualPath).isFile()) return `Evidence path is not a file: ${file}`;
      if (item.quote !== undefined) {
        if (typeof item.quote !== 'string' || !normalise(item.quote)) return `Invalid evidence quote in ${file}`;
        if (!normalise(readFileSync(actualPath, 'utf8')).includes(normalise(item.quote))) return `Evidence quote not found in ${file}`;
      }
    } catch (error) {
      if (error.code === 'ENOENT') return `Missing evidence file: ${file}`;
      return `Cannot read evidence file: ${file} (${error.code ?? error.message})`;
    }
  }
  return null;
}

function insideRun(runRoot, path) {
  const rel = relative(runRoot, path);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function entryTitles(text) {
  return Array.from(text.matchAll(/^###[ \t]+([^\r\n]+)/gm), ([, title]) => title.trim());
}

function writeIndex(memoryDir, topics) {
  const lines = ['# Memory index', ''];
  for (const topic of topics) {
    const file = `${topic}.md`;
    const path = join(memoryDir, file);
    if (existsSync(path)) lines.push(`- [${topic}](${file}): ${entryTitles(readFileSync(path, 'utf8')).length} entries`);
  }
  writeFileSync(join(memoryDir, 'INDEX.md'), `${lines.join('\n')}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
