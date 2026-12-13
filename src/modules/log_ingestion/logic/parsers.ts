import type { AgentId, SessionRecord } from '../../../core/models/domain';

export interface ParseResult {
  readonly ok: boolean;
  readonly formatLabel: string;
  readonly records: SessionRecord[];
  readonly skippedLines: number;
  readonly error?: string;
}

const KNOWN_AGENT_ALIASES: Array<{ pattern: RegExp; agent: AgentId }> = [
  { pattern: /anti[-_\s]?gravity|agv/i, agent: 'antigravity' },
  { pattern: /codex|openai[-_\s]?cli|gpt-5.*codex|o[34]-codex/i, agent: 'codex' },
  { pattern: /opencode|open[-_\s]?code/i, agent: 'opencode' },
  { pattern: /claude[-_\s]?code|claude|anthropic/i, agent: 'claude-code' },
  { pattern: /gemini[-_\s]?cli|gemini/i, agent: 'gemini-cli' },
  { pattern: /cursor/i, agent: 'cursor' },
  { pattern: /windsurf|cascade|codeium/i, agent: 'windsurf' },
  { pattern: /aider/i, agent: 'aider' },
];

export function detectAgentId(rawHint?: string, modelHint?: string, filenameHint?: string): AgentId {
  const candidates = [rawHint, filenameHint, modelHint].filter(
    (s): s is string => typeof s === 'string' && s.trim().length > 0 && s.trim().toLowerCase() !== 'all'
  );
  for (const candidate of candidates) {
    for (const entry of KNOWN_AGENT_ALIASES) {
      if (entry.pattern.test(candidate)) {
        return entry.agent;
      }
    }
  }
  return 'custom';
}

function toSafeInt(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[,_\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.round(parsed));
    }
  }
  return 0;
}

function toOptionalCost(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return val;
  }
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val.replace(/[$,\s]/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return undefined;
}

function normalizeTimestamp(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const t = raw.trim();
    // Handle YYYY-MM (ccusage monthly)
    if (/^\d{4}-\d{2}$/.test(t)) {
      return `${t}-15T14:00:00.000Z`;
    }
    // Handle YYYY-MM-DD (ccusage daily)
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
      return `${t}T18:00:00.000Z`;
    }
    const parsed = new Date(t);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const parsed = new Date(ms);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return '2026-11-15T14:00:00.000Z';
}

function extractProjectName(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return 'local-workspace';
  }
  const normalized = raw.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  const segments = normalized.split('/').filter(Boolean);
  return segments[segments.length - 1] || 'local-workspace';
}

/**
 * First-class parser for official `ccusage` JSON exports:
 * - `ccusage daily --json` (`{ daily: [...], totals }`)
 * - `ccusage monthly --json` (`{ monthly: [...], totals }`)
 * - `ccusage session --json` (`{ sessions: [...], totals }`)
 * - `ccusage blocks --json` (`{ blocks: [...] }`)
 */
function parseCcusageRootObject(
  root: Record<string, unknown>,
  sourceId: string,
  filenameHint?: string
): ParseResult | null {
  const isDaily = Array.isArray(root.daily);
  const isMonthly = Array.isArray(root.monthly);
  const isBlocks = Array.isArray(root.blocks);
  const isCcusageSessions =
    Array.isArray(root.sessions) &&
    root.sessions.some(
      (s) =>
        s &&
        typeof s === 'object' &&
        ('sessionId' in s || 'cacheReadTokens' in s || 'cacheCreationTokens' in s || 'modelBreakdowns' in s)
    );

  if (!isDaily && !isMonthly && !isBlocks && !isCcusageSessions) {
    return null;
  }

  const records: SessionRecord[] = [];
  let skippedLines = 0;

  if (isBlocks) {
    const blocks = root.blocks as Array<Record<string, unknown>>;
    blocks.forEach((blk, idx) => {
      if (!blk || typeof blk !== 'object' || blk.isGap === true) {
        skippedLines++;
        return;
      }
      const tc = (blk.tokenCounts && typeof blk.tokenCounts === 'object'
        ? blk.tokenCounts
        : blk) as Record<string, unknown>;
      const baseInput = toSafeInt(tc.inputTokens);
      const output = toSafeInt(tc.outputTokens);
      const cacheRead = toSafeInt(tc.cacheReadInputTokens ?? tc.cacheReadTokens);
      const cacheCreate = toSafeInt(tc.cacheCreationInputTokens ?? tc.cacheCreationTokens);
      const totalInput = baseInput + cacheRead + cacheCreate;
      if (totalInput + output === 0) {
        skippedLines++;
        return;
      }
      const models = Array.isArray(blk.models) ? blk.models.map(String).filter(Boolean) : [];
      const model = models[0] || String(blk.model ?? 'claude-opus-4.6');
      const agent = detectAgentId(String(blk.agent ?? root.agent ?? ''), model, filenameHint || 'claude-code');
      records.push({
        id: `${sourceId}-ccblk-${idx}`,
        sourceId,
        agent,
        model,
        timestamp: normalizeTimestamp(blk.startTime ?? blk.actualEndTime ?? blk.endTime),
        inputTokens: totalInput,
        outputTokens: output,
        cachedTokens: cacheRead,
        cacheCreationTokens: cacheCreate,
        reasoningTokens: toSafeInt(tc.reasoningTokens ?? tc.reasoningOutputTokens),
        sessions: Math.max(1, toSafeInt(blk.entries ?? 1)),
        toolCalls: toSafeInt(blk.toolCalls ?? Math.round((toSafeInt(blk.entries) || 4) * 1.5)),
        project: extractProjectName(blk.projectPath ?? blk.project ?? '5h-billing-block'),
        estimatedCostUsd: toOptionalCost(blk.costUSD ?? blk.totalCost),
      });
    });

    if (records.length === 0) {
      return {
        ok: false,
        formatLabel: 'ccusage blocks JSON',
        records: [],
        skippedLines,
        error: 'ccusage blocks JSON found, but no non-gap blocks with token counts were present.',
      };
    }

    return {
      ok: true,
      formatLabel: 'ccusage blocks JSON',
      records,
      skippedLines,
    };
  }

  const listKey = isDaily ? 'daily' : isMonthly ? 'monthly' : 'sessions';
  const formatLabel = isDaily
    ? 'ccusage daily JSON'
    : isMonthly
      ? 'ccusage monthly JSON'
      : 'ccusage session JSON';
  const rows = root[listKey] as Array<Record<string, unknown>>;

  rows.forEach((row, idx) => {
    if (!row || typeof row !== 'object') {
      skippedLines++;
      return;
    }

    const rowTimestamp = normalizeTimestamp(
      row.date ?? row.period ?? row.month ?? row.lastActivity ?? row.timestamp
    );
    const rowProject = extractProjectName(row.projectPath ?? row.project ?? row.sessionId ?? 'ccusage-local');
    const metaAgents =
      row.metadata &&
      typeof row.metadata === 'object' &&
      Array.isArray((row.metadata as Record<string, unknown>).agents)
        ? ((row.metadata as Record<string, unknown>).agents as unknown[]).map(String)
        : [];
    const rowAgentHint = String(row.agent && row.agent !== 'all' ? row.agent : metaAgents[0] ?? root.agent ?? '');

    const breakdowns = Array.isArray(row.modelBreakdowns)
      ? (row.modelBreakdowns as Array<Record<string, unknown>>)
      : [];

    if (breakdowns.length > 0) {
      breakdowns.forEach((mb, bIdx) => {
        const baseInput = toSafeInt(mb.inputTokens);
        const output = toSafeInt(mb.outputTokens);
        const cacheRead = toSafeInt(mb.cacheReadTokens ?? mb.cachedInputTokens);
        const cacheCreate = toSafeInt(mb.cacheCreationTokens);
        const reasoning = toSafeInt(mb.reasoningTokens ?? mb.reasoningOutputTokens);
        const totalInput = baseInput + cacheRead + cacheCreate;
        if (totalInput + output + reasoning === 0) {
          skippedLines++;
          return;
        }
        const modelName = String(mb.modelName ?? mb.model ?? 'unknown-model');
        const detected = detectAgentId(
          String(mb.agent ?? rowAgentHint),
          modelName,
          filenameHint
        );
        const agent = detected === 'custom' ? 'claude-code' : detected;
        records.push({
          id: `${sourceId}-cc-${idx}-${bIdx}`,
          sourceId,
          agent,
          model: modelName,
          timestamp: rowTimestamp,
          inputTokens: totalInput,
          outputTokens: output,
          cachedTokens: cacheRead,
          cacheCreationTokens: cacheCreate,
          reasoningTokens: reasoning,
          sessions: 1,
          toolCalls: toSafeInt(mb.toolCalls ?? 0),
          project: rowProject,
          estimatedCostUsd: toOptionalCost(mb.cost ?? mb.costUSD ?? mb.totalCost),
        });
      });
      return;
    }

    // Fallback when --breakdown is not included in ccusage output
    const baseInput = toSafeInt(row.inputTokens);
    const output = toSafeInt(row.outputTokens);
    const cacheRead = toSafeInt(row.cacheReadTokens ?? row.cachedInputTokens);
    const cacheCreate = toSafeInt(row.cacheCreationTokens);
    const reasoning = toSafeInt(row.reasoningTokens ?? row.reasoningOutputTokens);
    const totalInput = baseInput + cacheRead + cacheCreate;
    if (totalInput + output + reasoning === 0) {
      skippedLines++;
      return;
    }
    const modelsUsed = Array.isArray(row.modelsUsed) ? row.modelsUsed.map(String) : [];
    const modelName = modelsUsed[0] || String(row.model ?? 'claude-opus-4.6');
    const detected = detectAgentId(rowAgentHint, modelName, filenameHint);
    const agent = detected === 'custom' ? 'claude-code' : detected;
    records.push({
      id: `${sourceId}-cc-${idx}`,
      sourceId,
      agent,
      model: modelName,
      timestamp: rowTimestamp,
      inputTokens: totalInput,
      outputTokens: output,
      cachedTokens: cacheRead,
      cacheCreationTokens: cacheCreate,
      reasoningTokens: reasoning,
      sessions: Math.max(1, toSafeInt(row.sessions ?? 1)),
      toolCalls: toSafeInt(row.toolCalls ?? 0),
      project: rowProject,
      estimatedCostUsd: toOptionalCost(row.totalCost ?? row.costUSD ?? row.cost),
    });
  });

  if (records.length === 0) {
    return {
      ok: false,
      formatLabel,
      records: [],
      skippedLines,
      error: `Valid ${formatLabel} structure detected, but no non-zero token entries were found.`,
    };
  }

  return {
    ok: true,
    formatLabel,
    records,
    skippedLines,
  };
}

function extractRecordFromObject(
  obj: Record<string, unknown>,
  sourceId: string,
  index: number,
  filenameHint?: string
): { record: SessionRecord | null; format: string } {
  // 1. OpenAI Codex CLI ~/.codex/sessions/*.jsonl event shape
  const payload = (obj.payload && typeof obj.payload === 'object' ? obj.payload : null) as Record<
    string,
    unknown
  > | null;
  if (
    (obj.type === 'event_msg' && payload?.type === 'token_count') ||
    (obj.type === 'token_count' && obj.info)
  ) {
    const info = ((payload?.info ?? obj.info) as Record<string, unknown> | undefined) ?? {};
    const usage = ((info.last_token_usage ?? info.total_token_usage ?? info) as Record<
      string,
      unknown
    >);
    const input = toSafeInt(usage.input_tokens);
    const output = toSafeInt(usage.output_tokens);
    const cached = toSafeInt(usage.cached_input_tokens ?? usage.cache_read_input_tokens);
    const reasoning = toSafeInt(usage.reasoning_output_tokens);
    if (input + output + cached + reasoning === 0) {
      return { record: null, format: 'Codex CLI JSONL' };
    }
    const model = String(obj.model ?? payload?.model ?? 'gpt-5.3-codex');
    return {
      format: 'Codex CLI JSONL',
      record: {
        id: `${sourceId}-cdx-${index}`,
        sourceId,
        agent: 'codex',
        model,
        timestamp: normalizeTimestamp(obj.timestamp ?? payload?.timestamp),
        inputTokens: input,
        outputTokens: output,
        cachedTokens: cached,
        cacheCreationTokens: 0,
        reasoningTokens: reasoning,
        sessions: 1,
        toolCalls: toSafeInt(obj.tool_calls ?? payload?.tool_calls ?? 3),
        project: extractProjectName(obj.cwd ?? payload?.cwd ?? obj.project),
        estimatedCostUsd: toOptionalCost(obj.totalCost ?? obj.costUSD),
      },
    };
  }

  // 2. Claude Code ~/.claude/projects/*.jsonl shape (message.usage)
  const message = (obj.message && typeof obj.message === 'object' ? obj.message : null) as Record<
    string,
    unknown
  > | null;
  const claudeUsage = (message?.usage && typeof message.usage === 'object'
    ? message.usage
    : null) as Record<string, unknown> | null;
  if (claudeUsage) {
    const input = toSafeInt(claudeUsage.input_tokens);
    const output = toSafeInt(claudeUsage.output_tokens);
    const cacheRead = toSafeInt(claudeUsage.cache_read_input_tokens);
    const cacheCreate = toSafeInt(claudeUsage.cache_creation_input_tokens);
    const totalInput = input + cacheRead + cacheCreate;
    if (totalInput + output === 0) {
      return { record: null, format: 'Claude Code JSONL' };
    }
    const model = String(message?.model ?? obj.model ?? 'claude-opus-4.6');
    const contentArr = Array.isArray(message?.content) ? message.content : [];
    const toolUses = contentArr.filter(
      (c) => c && typeof c === 'object' && (c as Record<string, unknown>).type === 'tool_use'
    ).length;

    return {
      format: 'Claude Code JSONL',
      record: {
        id: `${sourceId}-clc-${index}`,
        sourceId,
        agent: detectAgentId(String(obj.agent ?? ''), model, filenameHint || 'claude-code'),
        model,
        timestamp: normalizeTimestamp(obj.timestamp ?? message?.timestamp),
        inputTokens: totalInput,
        outputTokens: output,
        cachedTokens: cacheRead,
        cacheCreationTokens: cacheCreate,
        reasoningTokens: toSafeInt(claudeUsage.thinking_tokens ?? claudeUsage.reasoning_tokens),
        sessions: 1,
        toolCalls: toolUses || toSafeInt(obj.toolCalls ?? obj.tool_calls),
        project: extractProjectName(obj.cwd ?? obj.project ?? obj.workspace),
        estimatedCostUsd: toOptionalCost(obj.costUSD ?? obj.totalCost),
      },
    };
  }

  // 3. Gemini CLI / Antigravity tokens block shape
  const tokensObj = (obj.tokens && typeof obj.tokens === 'object' ? obj.tokens : null) as Record<
    string,
    unknown
  > | null;
  if (tokensObj) {
    const input = toSafeInt(tokensObj.input ?? tokensObj.inputTokens ?? tokensObj.prompt);
    const output = toSafeInt(tokensObj.output ?? tokensObj.outputTokens ?? tokensObj.candidates);
    const cached = toSafeInt(tokensObj.cached ?? tokensObj.cachedTokens ?? tokensObj.cacheRead);
    const cacheCreate = toSafeInt(tokensObj.cacheCreation ?? tokensObj.cacheWrite);
    const reasoning = toSafeInt(tokensObj.thoughts ?? tokensObj.reasoning ?? tokensObj.thinking);
    if (input + output + cached + reasoning === 0) {
      return { record: null, format: 'Antigravity / Gemini JSON' };
    }
    const model = String(obj.model ?? 'gemini-3.1-pro');
    const agent = detectAgentId(
      String(obj.agent ?? obj.source ?? ''),
      model,
      filenameHint || 'antigravity'
    );
    return {
      format: agent === 'antigravity' ? 'Antigravity Telemetry JSON' : 'Gemini CLI JSON',
      record: {
        id: `${sourceId}-agv-${index}`,
        sourceId,
        agent,
        model,
        timestamp: normalizeTimestamp(obj.timestamp ?? obj.createdAt ?? obj.date),
        inputTokens: input,
        outputTokens: output,
        cachedTokens: cached,
        cacheCreationTokens: cacheCreate,
        reasoningTokens: reasoning,
        sessions: Math.max(1, toSafeInt(obj.sessions || 1)),
        toolCalls: toSafeInt(obj.toolCalls ?? obj.tool_calls ?? tokensObj.tool),
        project: extractProjectName(obj.workspace ?? obj.project ?? obj.repo ?? obj.cwd),
        estimatedCostUsd: toOptionalCost(obj.totalCost ?? obj.costUSD),
      },
    };
  }

  // 4. Flat AgentPass / Generic JSON / OpenAI usage shape
  const usageObj = (obj.usage && typeof obj.usage === 'object' ? obj.usage : obj) as Record<
    string,
    unknown
  >;
  const input = toSafeInt(
    usageObj.inputTokens ??
      usageObj.input_tokens ??
      usageObj.promptTokens ??
      usageObj.prompt_tokens
  );
  const output = toSafeInt(
    usageObj.outputTokens ??
      usageObj.output_tokens ??
      usageObj.completionTokens ??
      usageObj.completion_tokens
  );
  const cached = toSafeInt(
    usageObj.cachedTokens ??
      usageObj.cacheReadTokens ??
      usageObj.cached_tokens ??
      usageObj.cached_input_tokens ??
      usageObj.cache_read_input_tokens
  );
  const cacheCreate = toSafeInt(
    usageObj.cacheCreationTokens ?? usageObj.cache_creation_tokens ?? usageObj.cache_creation_input_tokens
  );
  const reasoning = toSafeInt(
    usageObj.reasoningTokens ??
      usageObj.reasoning_tokens ??
      usageObj.thoughts_tokens ??
      usageObj.thinking_tokens
  );
  const fallbackTotal = toSafeInt(usageObj.totalTokens ?? usageObj.total_tokens);

  if (input + output + cached + cacheCreate + reasoning === 0 && fallbackTotal === 0) {
    return { record: null, format: 'Generic JSON' };
  }

  const finalInput = input > 0 ? input : Math.round(fallbackTotal * 0.78);
  const finalOutput = output > 0 ? output : Math.max(0, fallbackTotal - finalInput);
  const model = String(obj.model ?? usageObj.model ?? 'unknown-model');
  const agent = detectAgentId(
    String(obj.agent ?? obj.tool ?? obj.provider ?? ''),
    model,
    filenameHint
  );

  return {
    format: 'AgentPass / Standard JSON',
    record: {
      id: `${sourceId}-std-${index}`,
      sourceId,
      agent,
      model,
      timestamp: normalizeTimestamp(obj.timestamp ?? obj.date ?? obj.period ?? obj.created_at),
      inputTokens: finalInput,
      outputTokens: finalOutput,
      cachedTokens: cached,
      cacheCreationTokens: cacheCreate,
      reasoningTokens: reasoning,
      sessions: Math.max(1, toSafeInt(obj.sessions || 1)),
      toolCalls: toSafeInt(obj.toolCalls ?? obj.tool_calls ?? 0),
      project: extractProjectName(obj.project ?? obj.workspace ?? obj.repo ?? obj.cwd),
      estimatedCostUsd: toOptionalCost(obj.totalCost ?? obj.costUSD ?? obj.cost),
    },
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvContent(content: string, sourceId: string, filenameHint?: string): ParseResult {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return {
      ok: false,
      formatLabel: 'CSV',
      records: [],
      skippedLines: 0,
      error: 'CSV input must include a header row and at least one data row.',
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  const hasTokenHeader = headers.some((h) =>
    /token|input|output|prompt|completion|cached|reasoning/.test(h)
  );
  if (!hasTokenHeader) {
    return {
      ok: false,
      formatLabel: 'CSV',
      records: [],
      skippedLines: 0,
      error:
        'Unrecognized CSV columns. Include columns such as input_tokens, output_tokens, total_tokens, agent, model, or date.',
    };
  }

  const records: SessionRecord[] = [];
  let skippedLines = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rowObj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = cols[idx] ?? '';
    });
    const extracted = extractRecordFromObject(rowObj, sourceId, i, filenameHint);
    if (extracted.record) {
      records.push(extracted.record);
    } else {
      skippedLines++;
    }
  }

  if (records.length === 0) {
    return {
      ok: false,
      formatLabel: 'CSV',
      records: [],
      skippedLines,
      error: 'No valid token rows were found in the CSV file.',
    };
  }

  return {
    ok: true,
    formatLabel: 'Agent Telemetry CSV',
    records,
    skippedLines,
  };
}

export function parseAgentLogText(
  rawText: string,
  sourceId: string,
  filenameHint?: string
): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      formatLabel: 'Empty',
      records: [],
      skippedLines: 0,
      error: 'Input is empty. Drop a local activity file or paste JSON, JSONL, or CSV data.',
    };
  }

  // Try whole-document JSON first
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;

      // Check official ccusage JSON output formats first
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const ccResult = parseCcusageRootObject(
          parsed as Record<string, unknown>,
          sourceId,
          filenameHint
        );
        if (ccResult) {
          return ccResult;
        }
      }

      const items: Record<string, unknown>[] = [];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            items.push(item as Record<string, unknown>);
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        const root = parsed as Record<string, unknown>;
        const nestedArray =
          (Array.isArray(root.records) && root.records) ||
          (Array.isArray(root.sessions) && root.sessions) ||
          (Array.isArray(root.messages) && root.messages) ||
          (Array.isArray(root.events) && root.events);

        if (nestedArray) {
          for (const item of nestedArray) {
            if (item && typeof item === 'object') {
              items.push({
                agent: root.agent,
                workspace: root.workspace ?? root.project ?? root.cwd,
                ...(item as Record<string, unknown>),
              });
            }
          }
        } else {
          items.push(root);
        }
      }

      const records: SessionRecord[] = [];
      let detectedFormat = 'Standard JSON';
      let skippedLines = 0;

      items.forEach((item, idx) => {
        const res = extractRecordFromObject(item, sourceId, idx, filenameHint);
        if (res.record) {
          records.push(res.record);
          detectedFormat = res.format;
        } else {
          skippedLines++;
        }
      });

      if (records.length > 0) {
        return {
          ok: true,
          formatLabel: detectedFormat,
          records,
          skippedLines,
        };
      }
      return {
        ok: false,
        formatLabel: 'JSON',
        records: [],
        skippedLines,
        error:
          'Valid JSON detected, but no token usage fields (inputTokens, outputTokens, tokens, or usage) were found.',
      };
    } catch {
      // Fall through to JSONL line-by-line parser
    }
  }

  // Try JSONL (one JSON object per line — standard for Codex & Claude Code)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const looksLikeJsonl = lines.some((l) => l.startsWith('{') && l.endsWith('}'));
  if (looksLikeJsonl) {
    const records: SessionRecord[] = [];
    let skippedLines = 0;
    let detectedFormat = 'JSONL Session Log';

    lines.forEach((line, idx) => {
      if (!line.startsWith('{')) {
        skippedLines++;
        return;
      }
      try {
        const parsed = JSON.parse(line) as Record<string, unknown>;
        const res = extractRecordFromObject(parsed, sourceId, idx, filenameHint);
        if (res.record) {
          records.push(res.record);
          detectedFormat = res.format;
        } else {
          skippedLines++;
        }
      } catch {
        skippedLines++;
      }
    });

    if (records.length > 0) {
      return {
        ok: true,
        formatLabel: detectedFormat,
        records,
        skippedLines,
      };
    }

    return {
      ok: false,
      formatLabel: 'JSONL',
      records: [],
      skippedLines,
      error:
        'Could not find token events in this JSONL log. Ensure lines include Codex token_count, Claude usage, or Antigravity token fields.',
    };
  }

  // Try CSV
  if (lines[0]?.includes(',')) {
    return parseCsvContent(trimmed, sourceId, filenameHint);
  }

  return {
    ok: false,
    formatLabel: 'Unrecognized',
    records: [],
    skippedLines: lines.length,
    error:
      'Unsupported format. Please provide JSON, JSONL (Antigravity, Claude Code, Codex, Gemini CLI, Cursor), or CSV activity logs.',
  };
}
