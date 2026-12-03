#!/usr/bin/env node
// Runs Playwright for a human-approved run and writes a compact results summary.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { activeRunDir } from '../.claude/hooks/guard.mjs';
import { automationSpecs, readJson } from './validate-run.mjs';

export function isApproved(approval) {
  return approval?.decision === 'approved';
}

export function reseedWaitMs(now) {
  const minute = now.getUTCMinutes();
  if (minute >= 6 && minute < 57) return 0;
  const minutesUntilOpen = minute >= 57 ? 66 - minute : 6 - minute;
  return minutesUntilOpen * 60_000 - now.getUTCSeconds() * 1000 - now.getUTCMilliseconds();
}

export function summarizeResults(raw, { ranAt, playwrightVersion, exitCode }) {
  return { ranAt, playwrightVersion, exitCode, tests: suiteTests(raw?.suites ?? []) };
}

function suiteTests(suites) {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).flatMap((spec) => spec.tests.map((test) => summarizeTest(spec.title, test))),
    ...suiteTests(suite.suites ?? []),
  ]);
}

function summarizeTest(title, test) {
  const result = test.results.at(-1);
  const message = result?.error?.message ?? result?.errors?.[0]?.message;
  const status = ['passed', 'failed', 'timedOut'].includes(result?.status) ? result.status : 'skipped';
  return {
    title,
    caseId: title.match(/^TC-\d+/)?.[0] ?? null,
    status,
    durationMs: result?.duration ?? 0,
    error: message ? stripVTControlCharacters(message).split(/\r?\n/, 1)[0] : null,
  };
}

function runAutomation() {
  const projectDir = resolve(import.meta.dirname, '..');
  const config = JSON.parse(readFileSync(join(projectDir, 'config/workflow.json'), 'utf8'));
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'no-reseed-guard': { type: 'boolean' } } });
  if (positionals.length > 1) throw new Error('Usage: npm run automation -- [run dir] [--no-reseed-guard]');
  const runDir = positionals[0] ? resolve(positionals[0]) : activeRunDir(config, projectDir);
  if (!runDir) throw new Error('No run folder given and no active run.');
  if (!isApproved(readJson(join(runDir, config.approvalFile)))) {
    throw new Error(`Automation requires ${config.approvalFile} with decision "approved".`);
  }
  const testDir = join(runDir, 'automation');
  if (!automationSpecs(testDir).length) throw new Error(`No *.spec.ts found in ${testDir}.`);
  const now = new Date();
  const wait = reseedWaitMs(now);
  if (wait && !values['no-reseed-guard']) {
    throw new Error(`Reseed window (UTC minutes 57–05). Wait ${Math.ceil(wait / 1000)} seconds and retry.`);
  }

  const { version: playwrightVersion } = createRequire(import.meta.url)('@playwright/test/package.json');
  const rawPath = join(runDir, 'automation-results.raw.json');
  const summaryPath = join(runDir, 'automation-results.json');
  rmSync(rawPath, { force: true });
  rmSync(summaryPath, { force: true });
  const child = spawnSync('npx playwright test -c automation/playwright.config.mjs', {
    cwd: projectDir,
    env: { ...process.env, QA_AUTOMATION_DIR: testDir, QA_AUTOMATION_RESULTS: rawPath },
    shell: true,
    stdio: 'inherit',
  });
  const exitCode = child.status ?? 1;
  const raw = readJson(rawPath);
  const summary = summarizeResults(raw, { ranAt: now.toISOString(), playwrightVersion, exitCode });
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  const count = (status) => summary.tests.filter((t) => t.status === status).length;
  console.log(`Automation: ${summary.tests.length} tests, ${count('passed')} passed, ${count('failed')} failed, ${count('timedOut')} timed out, ${count('skipped')} skipped (exit ${exitCode})`);
  console.log(`Written ${summaryPath}`);
  if (child.error) console.error(child.error.message);
  if (!Array.isArray(raw?.suites)) {
    console.error(`Playwright did not write a readable JSON report at ${rawPath}.`);
    return exitCode || 1;
  }
  return exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = runAutomation();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
