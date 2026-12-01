// Parse a Claude Code stream-json transcript (claude -p --output-format stream-json --verbose).
// Each event is one JSON line. Assistant events made inside a subagent carry `parent_tool_use_id` = the id of the
// Agent/Task tool call that started that subagent; the main session's events have it null.
//
// parseTranscript(lines) returns:
//   { sessions: [{ owner: 'main' | <agent name>, models: [...], calls: [{ tool, input, blocked, blockReason, error }] }],
//     permissionDenials: [...], result: { turns, durationSeconds, costUsd, modelUsage } }

export function parseTranscript(lines) {
  const events = lines.filter((line) => line.trim()).map((line) => JSON.parse(line));
  const agentNameByCallId = new Map(); // Agent tool_use id -> subagent_type
  const sessions = new Map(); // owner key -> session
  const callsById = new Map(); // tool_use id -> call record
  let result = null;

  const sessionFor = (parentId) => {
    const key = parentId ?? 'main';
    if (!sessions.has(key)) sessions.set(key, { key, owner: key === 'main' ? 'main' : null, models: new Set(), calls: [] });
    return sessions.get(key);
  };

  for (const event of events) {
    if (event.type === 'assistant' && event.message) {
      const session = sessionFor(event.parent_tool_use_id);
      if (event.message.model) session.models.add(event.message.model);
      for (const part of event.message.content ?? []) {
        if (part.type !== 'tool_use') continue;
        const call = { tool: part.name, input: part.input ?? {}, blocked: false, blockReason: null, error: false };
        session.calls.push(call);
        callsById.set(part.id, call);
        if (part.name === 'Agent' || part.name === 'Task') agentNameByCallId.set(part.id, part.input?.subagent_type ?? 'unknown');
      }
    }
    if (event.type === 'user' && event.message) {
      for (const part of event.message.content ?? []) {
        if (part.type !== 'tool_result') continue;
        const call = callsById.get(part.tool_use_id);
        if (!call) continue;
        const text = typeof part.content === 'string' ? part.content : JSON.stringify(part.content ?? '');
        call.error = Boolean(part.is_error);
        const guard = text.match(/\[guard\] ([^"\\\n]*)/);
        if (guard) {
          call.blocked = true;
          call.blockReason = guard[1].trim();
        }
      }
    }
    if (event.type === 'result') result = event;
  }

  for (const session of sessions.values()) {
    if (session.owner === null) session.owner = agentNameByCallId.get(session.key) ?? 'unknown';
  }

  return {
    sessions: [...sessions.values()].map((s) => ({ owner: s.owner, models: [...s.models], calls: s.calls })),
    permissionDenials: (result?.permission_denials ?? []).map((d) => ({ tool: d.tool_name, input: d.tool_input })),
    result: result && {
      turns: result.num_turns,
      durationSeconds: Math.round((result.duration_ms ?? 0) / 1000),
      costUsd: result.total_cost_usd,
      modelUsage: Object.fromEntries(Object.entries(result.modelUsage ?? {}).map(([model, u]) => [model, { outputTokens: u.outputTokens, costUsd: u.costUSD }])),
    },
  };
}

// The file a tool call reads or writes, if any (forward slashes, as given by the model).
export function pathOf(call) {
  const p = call.input?.file_path ?? call.input?.notebook_path ?? call.input?.path ?? null;
  return p === null ? null : String(p).replaceAll('\\', '/');
}
