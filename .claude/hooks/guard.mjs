#!/usr/bin/env node
// PreToolUse hook. Claude Code sends the planned tool call as JSON on stdin.
// Exit code 0 = allow. Exit code 2 = block; the stderr text is shown to Claude as the reason.
//
// Rules (all read from config/workflow.json):
//   1. File writes (Write/Edit/NotebookEdit) only inside the active run folder.
//   2. Nobody but a person writes APPROVAL.json: agents can't write it or run the approve script.
//   3. Playwright MCP tools are blocked until the active run has an approved APPROVAL.json.
//   4. browser_navigate only to hosts in allowedHosts.
//   5. Only a person runs the memory script to accept or reject proposals.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative, sep, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

export function decide(call, projectDir) {
  const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
  const tool = call.tool_name ?? '';
  const input = call.tool_input ?? {};
  const runDir = activeRunDir(config, projectDir);

  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    const target = resolve(projectDir, input.file_path ?? input.notebook_path ?? '');
    if (basename(target) === config.approvalFile) {
      return block(`${config.approvalFile} is written only by a person (npm run approve). Ask the user to review and approve.`);
    }
    if (config.protectedFiles.includes(basename(target))) {
      return block(`${basename(target)} is written only by a hook or the operator; it is independent evidence.`);
    }
    if (!runDir) return block('No active run. A person starts one with: npm run new-run');
    if (!isInside(target, runDir)) {
      return block(`Writes are allowed only inside the active run folder ${relative(projectDir, runDir)}`);
    }
    const firstFolder = relative(runDir, target).split(sep)[0];
    if (config.protectedDirs.includes(firstFolder)) {
      return block(`${firstFolder}/ is written only by the operator (session transcripts).`);
    }
    return allow();
  }

  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = String(input.command ?? '');
    if (/approve(\.mjs)?\b/.test(command) || command.includes(config.approvalFile)) {
      return block('Approval is a human step. Do not run the approve script or touch APPROVAL.json.');
    }
    if (/(?:\bnpm(?:\.cmd|\.ps1)?\s+run(?:-script)?\s+["']?memory["']?(?:\s+--)?|[\s/\\"']memory\.mjs["']?|^memory\.mjs)\s+["']?(?:accept|reject)(?=$|[\s"';&|])/i.test(command)) {
      return block('Accepting memory is a human step. Propose entries in 10-memory-proposals.json and ask the user to review.');
    }
    if (config.protectedFiles.some((name) => command.includes(name)) || config.protectedDirs.some((dir) => command.includes(`${dir}/`) || command.includes(`${dir}\\`))) {
      return block('Protected evidence (tool log, transcripts, approval) is not touched from the shell.');
    }
    return allow();
  }

  if (tool.startsWith('mcp__playwright__')) {
    if (!runDir) return block('No active run. A person starts one with: npm run new-run');
    const approval = readApproval(resolve(runDir, config.approvalFile));
    if (approval?.decision !== 'approved') {
      return block(`Browser execution is blocked: ${relative(projectDir, runDir)}/${config.approvalFile} is missing or not approved. Stop and ask the user to review 02-test-cases.md and run npm run approve.`);
    }
    if (tool === 'mcp__playwright__browser_take_screenshot' && input.filename) {
      const target = resolve(projectDir, String(input.filename));
      const evidenceDir = resolve(runDir, 'evidence');
      if (!target.startsWith(`${evidenceDir}${sep}`)) {
        return block(`Screenshots go in the run's evidence folder: pass filename "${relative(projectDir, evidenceDir).split(sep).join('/')}/<case id>-<step>.png".`);
      }
    }
    if (tool === 'mcp__playwright__browser_navigate') {
      const host = safeHost(input.url);
      if (!config.allowedHosts.some((allowed) => host === allowed || host?.endsWith(`.${allowed}`))) {
        return block(`Navigation to "${host ?? input.url}" is not allowed. Allowed hosts: ${config.allowedHosts.join(', ')}`);
      }
    }
    return allow();
  }

  return allow();
}

export function activeRunDir(config, projectDir) {
  const file = resolve(projectDir, config.activeRunFile);
  if (!existsSync(file)) return null;
  const runId = readFileSync(file, 'utf8').trim();
  const dir = resolve(projectDir, config.runsDir, runId);
  return runId && existsSync(dir) ? dir : null;
}

function readApproval(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null; // missing or broken file = not approved
  }
}

function isInside(target, dir) {
  const rel = relative(dir, target);
  return rel !== '' && !rel.startsWith('..') && !rel.startsWith(sep) && !/^[a-zA-Z]:/.test(rel);
}

function safeHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

const allow = () => ({ allowed: true });
const block = (reason) => ({ allowed: false, reason });

// Run as a hook (not when imported by the tests).
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const call = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const projectDir = process.env.CLAUDE_PROJECT_DIR ?? call.cwd ?? process.cwd();
  // Maintainers can switch the guard off for a whole session (set before starting Claude Code).
  // An agent cannot change the environment of a hook process, so it cannot use this.
  if (process.env.QA_GUARD === 'off') process.exit(0);
  const result = decide(call, projectDir);
  if (!result.allowed) {
    process.stderr.write(`[guard] ${result.reason}\n`);
    process.exit(2);
  }
}
