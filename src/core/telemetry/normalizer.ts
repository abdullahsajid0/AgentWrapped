import type { AgentId } from '../models/domain';
import { cleanModelDisplayName } from './pricing';

export type TokenQuality = 'exact' | 'mixed' | 'estimated';
export type TimestampQuality = 'exact' | 'session' | 'file';

/**
 * Canonical streaming-redacted telemetry event.
 * Raw prompt text, assistant replies, diffs, and tool arguments NEVER enter this type.
 */
export interface CanonicalUsageEvent {
  readonly agent: AgentId;
  readonly sessionId: string;
  readonly timestampMs: number;
  readonly model: string;
  readonly freshInputTokens: number; // ALWAYS excludes cached input & cache writes
  readonly cacheReadTokens: number;
  readonly cacheCreateTokens: number;
  readonly outputTokens: number; // Total output (visible + reasoning)
  readonly reasoningTokens: number;
  readonly toolsUsed: readonly string[]; // Tool names only, never args
  readonly projectKey: string;
  readonly tokenQuality: TokenQuality;
  readonly timestampQuality: TimestampQuality;
  readonly isSubagent?: boolean;
}

export interface AgentCoverageNote {
  readonly agent: AgentId;
  readonly firstTimestampMs: number;
  readonly lastTimestampMs: number;
  readonly coverageDays: number;
  readonly eventCount: number;
  readonly tokenQuality: TokenQuality;
  readonly reportsCacheMetrics: boolean;
  readonly retentionWarning?: string;
  readonly recommendation?: string;
}

/**
 * Deterministic workspace name redactor ("Project A", "Project B", ...).
 */
export class ProjectRedactor {
  private readonly map = new Map<string, string>();
  private counter = 0;

  mask(rawProject: string, redact: boolean): string {
    const cleaned = rawProject.trim() || 'workspace';
    if (!redact) return cleaned;
    const existing = this.map.get(cleaned);
    if (existing) return existing;
    const label = this.counter < 26
      ? `Project ${String.fromCharCode(65 + this.counter)}`
      : `Project ${this.counter + 1}`;
    this.counter += 1;
    this.map.set(cleaned, label);
    return label;
  }
}

/**
 * Claude Code JSONL Parser:
 * - Deduplicates streamed assistant turns via `message.id` (locking tokens/timestamp to first line seen,
 *   while merging `tool_use` names from subsequent streamed chunks).
 * - Handles child `iterations[]` advisor records (`<message.id>:advisor:<ordinal>`).
 * - Normalizes Anthropic accounting: `input_tokens` already excludes cache reads/writes;
 *   `cacheCreateTokens = max(cache_creation_input_tokens, ephemeral_5m + ephemeral_1h)`.
 */
export function parseClaudeCodeJsonlLines(
  lines: readonly string[],
  opts: {
    sessionId: string;
    projectKey: string;
    fallbackTimestampMs: number;
    isSubagent?: boolean;
  }
): CanonicalUsageEvent[] {
  const seen = new Map<
    string,
    {
      event: Omit<CanonicalUsageEvent, 'toolsUsed'>;
      tools: string[];
    }
  >();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || (!line.includes('usage') && !line.includes('tool_use'))) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const message = (obj.message && typeof obj.message === 'object'
      ? (obj.message as Record<string, unknown>)
      : obj) as Record<string, unknown>;
    const usage =
      (message.usage as Record<string, unknown> | undefined) ??
      (obj.usage as Record<string, unknown> | undefined);

    const tsRaw = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : NaN;
    const timestampMs = Number.isFinite(tsRaw) ? tsRaw : opts.fallbackTimestampMs;

    const msgId =
      typeof message.id === 'string' && message.id.trim()
        ? message.id.trim()
        : `claude:${timestampMs}`;
    const reqId =
      typeof obj.requestId === 'string' && obj.requestId.trim()
        ? obj.requestId.trim()
        : typeof obj.request_id === 'string' && obj.request_id.trim()
        ? obj.request_id.trim()
        : '';
    const dedupKey = reqId ? `${msgId}:${reqId}` : msgId;

    const toolsInLine: string[] = [];
    if (Array.isArray(message.content)) {
      for (const block of message.content) {
        if (block && typeof block === 'object') {
          const b = block as Record<string, unknown>;
          if (b.type === 'tool_use' && typeof b.name === 'string' && b.name.trim()) {
            toolsInLine.push(b.name.trim());
          }
        }
      }
    }

    const existing = seen.get(dedupKey);
    if (existing) {
      for (const t of toolsInLine) existing.tools.push(t);
      if (usage) {
        const freshInput = toSafeInt(usage.input_tokens);
        const output = toSafeInt(usage.output_tokens);
        const cacheRead = toSafeInt(usage.cache_read_input_tokens);
        const cacheCreationObj =
          usage.cache_creation && typeof usage.cache_creation === 'object'
            ? (usage.cache_creation as Record<string, unknown>)
            : undefined;
        const ephemeralSum =
          toSafeInt(cacheCreationObj?.ephemeral_5m_input_tokens) +
          toSafeInt(cacheCreationObj?.ephemeral_1h_input_tokens);
        const cacheCreate = Math.max(toSafeInt(usage.cache_creation_input_tokens), ephemeralSum);
        const reasoning = toSafeInt(usage.reasoning_tokens ?? usage.thinking_tokens);

        existing.event = {
          ...existing.event,
          freshInputTokens: Math.max(existing.event.freshInputTokens, freshInput),
          outputTokens: Math.max(existing.event.outputTokens, output),
          cacheReadTokens: Math.max(existing.event.cacheReadTokens, cacheRead),
          cacheCreateTokens: Math.max(existing.event.cacheCreateTokens, cacheCreate),
          reasoningTokens: Math.max(existing.event.reasoningTokens, reasoning),
        };
      }
      continue;
    }

    if (usage) {
      const freshInput = toSafeInt(usage.input_tokens);
      const output = toSafeInt(usage.output_tokens);
      const cacheRead = toSafeInt(usage.cache_read_input_tokens);
      const cacheCreationObj =
        usage.cache_creation && typeof usage.cache_creation === 'object'
          ? (usage.cache_creation as Record<string, unknown>)
          : undefined;
      const ephemeralSum =
        toSafeInt(cacheCreationObj?.ephemeral_5m_input_tokens) +
        toSafeInt(cacheCreationObj?.ephemeral_1h_input_tokens);
      const cacheCreate = Math.max(toSafeInt(usage.cache_creation_input_tokens), ephemeralSum);
      const reasoning = toSafeInt(usage.reasoning_tokens ?? usage.thinking_tokens);

      if (freshInput + output + cacheRead + cacheCreate > 0) {
        seen.set(dedupKey, {
          event: {
            agent: 'claude-code',
            sessionId: opts.sessionId,
            timestampMs,
            model: cleanModelDisplayName(String(message.model ?? obj.model ?? 'claude-sonnet-4.6')),
            freshInputTokens: freshInput,
            cacheReadTokens: cacheRead,
            cacheCreateTokens: cacheCreate,
            outputTokens: output,
            reasoningTokens: reasoning,
            projectKey: opts.projectKey,
            tokenQuality: 'exact',
            timestampQuality: Number.isFinite(tsRaw) ? 'exact' : 'file',
            isSubagent: opts.isSubagent,
          },
          tools: [...toolsInLine],
        });
      }

      // Handle child iterations[] advisor records
      if (Array.isArray(usage.iterations)) {
        usage.iterations.forEach((iter, ordinal) => {
          if (!iter || typeof iter !== 'object') return;
          const it = iter as Record<string, unknown>;
          const iterKey = `${msgId}:advisor:${ordinal}`;
          if (seen.has(iterKey)) return;
          const iIn = toSafeInt(it.input_tokens);
          const iOut = toSafeInt(it.output_tokens);
          const iRead = toSafeInt(it.cache_read_input_tokens);
          const iCreate = toSafeInt(it.cache_creation_input_tokens);
          if (iIn + iOut + iRead + iCreate > 0) {
            seen.set(iterKey, {
              event: {
                agent: 'claude-code',
                sessionId: opts.sessionId,
                timestampMs,
                model: cleanModelDisplayName(String(it.model ?? message.model ?? 'claude-sonnet-4.6')),
                freshInputTokens: iIn,
                cacheReadTokens: iRead,
                cacheCreateTokens: iCreate,
                outputTokens: iOut,
                reasoningTokens: 0,
                projectKey: opts.projectKey,
                tokenQuality: 'exact',
                timestampQuality: Number.isFinite(tsRaw) ? 'exact' : 'file',
                isSubagent: true,
              },
              tools: [],
            });
          }
        });
      }
    }
  }

  return Array.from(seen.values()).map(({ event, tools }) => ({
    ...event,
    toolsUsed: tools,
  }));
}

interface CodexCumulative {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
}

/**
 * OpenAI Codex CLI Rollout JSONL Parser:
 * - Fast byte/substring pre-filter before `JSON.parse()`
 * - Computes incremental deltas from cumulative `payload.info.total_token_usage`
 * - Handles rollbacks/backtracking by falling back to positive `last_token_usage`
 * - Deduplicates consecutive identical `last_token_usage`-only entries
 * - Subtracts nested `cached_input_tokens` from `input_tokens` so `freshInputTokens` is never double-counted!
 */
export function parseCodexRolloutLines(
  lines: readonly string[],
  opts: {
    sessionId: string;
    projectKey: string;
    fallbackTimestampMs: number;
  }
): CanonicalUsageEvent[] {
  const events: CanonicalUsageEvent[] = [];
  let currentModel = 'GPT-5.3 Codex';
  let currentProject = opts.projectKey;
  let prevTotal: CodexCumulative | null = null;
  let lastOnlyFingerprint = '';

  for (const rawLine of lines) {
    // Fast pre-filter before JSON.parse
    const hasMeta = rawLine.includes('session_meta') || rawLine.includes('turn_context');
    const hasTokenCount = rawLine.includes('event_msg') && rawLine.includes('token_count');
    if (!hasMeta && !hasTokenCount) continue;

    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(rawLine) as Record<string, unknown>;
    } catch {
      continue;
    }

    const payload = (obj.payload && typeof obj.payload === 'object'
      ? (obj.payload as Record<string, unknown>)
      : obj) as Record<string, unknown>;

    if (obj.type === 'session_meta' || obj.type === 'turn_context') {
      if (typeof payload.model === 'string' && payload.model.trim()) {
        currentModel = cleanModelDisplayName(payload.model);
      }
      if (typeof payload.cwd === 'string' && payload.cwd.trim()) {
        const parts = payload.cwd.split(/[\\/]/).filter(Boolean);
        if (parts.length > 0) currentProject = parts[parts.length - 1];
      }
      continue;
    }

    if (obj.type !== 'event_msg' || payload.type !== 'token_count') continue;
    const info =
      payload.info && typeof payload.info === 'object'
        ? (payload.info as Record<string, unknown>)
        : undefined;
    if (!info) continue;

    const totalRaw =
      info.total_token_usage && typeof info.total_token_usage === 'object'
        ? (info.total_token_usage as Record<string, unknown>)
        : undefined;
    const lastRaw =
      info.last_token_usage && typeof info.last_token_usage === 'object'
        ? (info.last_token_usage as Record<string, unknown>)
        : undefined;

    let deltaInput = 0;
    let deltaCached = 0;
    let deltaOutput = 0;
    let deltaReasoning = 0;

    if (totalRaw) {
      const cur: CodexCumulative = {
        input: toSafeInt(totalRaw.input_tokens),
        cached: toSafeInt(totalRaw.cached_input_tokens),
        output: toSafeInt(totalRaw.output_tokens),
        reasoning: toSafeInt(totalRaw.reasoning_output_tokens),
      };

      if (!prevTotal) {
        deltaInput = cur.input;
        deltaCached = cur.cached;
        deltaOutput = cur.output;
        deltaReasoning = cur.reasoning;
      } else if (cur.input < prevTotal.input || cur.output < prevTotal.output) {
        // Rollback or backtracking detected -> fall back to positive last_token_usage
        if (lastRaw) {
          deltaInput = toSafeInt(lastRaw.input_tokens);
          deltaCached = toSafeInt(lastRaw.cached_input_tokens);
          deltaOutput = toSafeInt(lastRaw.output_tokens);
          deltaReasoning = toSafeInt(lastRaw.reasoning_output_tokens);
        } else {
          deltaInput = cur.input;
          deltaCached = cur.cached;
          deltaOutput = cur.output;
          deltaReasoning = cur.reasoning;
        }
      } else {
        deltaInput = Math.max(0, cur.input - prevTotal.input);
        deltaCached = Math.max(0, cur.cached - prevTotal.cached);
        deltaOutput = Math.max(0, cur.output - prevTotal.output);
        deltaReasoning = Math.max(0, cur.reasoning - prevTotal.reasoning);
      }
      prevTotal = cur;
      lastOnlyFingerprint = '';
    } else if (lastRaw) {
      const fp = `${lastRaw.input_tokens}:${lastRaw.cached_input_tokens}:${lastRaw.output_tokens}:${lastRaw.reasoning_output_tokens}`;
      if (fp === lastOnlyFingerprint) continue;
      lastOnlyFingerprint = fp;
      deltaInput = toSafeInt(lastRaw.input_tokens);
      deltaCached = toSafeInt(lastRaw.cached_input_tokens);
      deltaOutput = toSafeInt(lastRaw.output_tokens);
      deltaReasoning = toSafeInt(lastRaw.reasoning_output_tokens);
    }

    if (deltaInput + deltaOutput === 0) continue;

    // OpenAI nests cached_input_tokens inside input_tokens -> subtract to get true fresh input
    const freshInputTokens = Math.max(0, deltaInput - deltaCached);
    const tsRaw = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : NaN;
    const timestampMs = Number.isFinite(tsRaw) ? tsRaw : opts.fallbackTimestampMs;

    events.push({
      agent: 'codex',
      sessionId: opts.sessionId,
      timestampMs,
      model: currentModel,
      freshInputTokens,
      cacheReadTokens: deltaCached,
      cacheCreateTokens: 0,
      outputTokens: deltaOutput,
      reasoningTokens: deltaReasoning,
      toolsUsed: ['Bash'],
      projectKey: currentProject,
      tokenQuality: 'exact',
      timestampQuality: Number.isFinite(tsRaw) ? 'exact' : 'file',
    });
  }

  return events;
}

/**
 * Pure zero-dependency Protobuf wire decoder for Google Antigravity SQLite blobs.
 * Defensively handles varints, length-delimited submessages/strings, and fixed 32/64 values.
 */
interface ProtoField {
  fieldNumber: number;
  wireType: number;
  varint?: number;
  bytes?: Uint8Array;
}

export function decodeProtobufFields(buf: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let pos = 0;

  const readVarint = (): number | null => {
    let result = 0;
    let shift = 0;
    while (pos < buf.length) {
      const byte = buf[pos++];
      if (shift < 49) {
        result += (byte & 0x7f) * Math.pow(2, shift);
      }
      if ((byte & 0x80) === 0) return result;
      shift += 7;
      if (shift > 70) return null;
    }
    return null;
  };

  while (pos < buf.length) {
    const tag = readVarint();
    if (tag === null || tag === 0) break;
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag & 0x07;

    if (wireType === 0) {
      const v = readVarint();
      if (v === null) break;
      fields.push({ fieldNumber, wireType, varint: v });
    } else if (wireType === 1) {
      if (pos + 8 > buf.length) break;
      pos += 8;
    } else if (wireType === 2) {
      const len = readVarint();
      if (len === null || len < 0 || pos + len > buf.length) break;
      const bytes = buf.subarray(pos, pos + len);
      pos += len;
      fields.push({ fieldNumber, wireType, bytes });
    } else if (wireType === 5) {
      if (pos + 4 > buf.length) break;
      pos += 4;
    } else {
      break;
    }
  }
  return fields;
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

/**
 * Decodes Antigravity `gen_metadata.data` Protobuf blob:
 * Field 1 entries map model ID (field 3) -> model name (field 19).
 */
export function decodeAntigravityModelMap(blob: Uint8Array): Map<string, string> {
  const map = new Map<string, string>();
  for (const field of decodeProtobufFields(blob)) {
    if (field.fieldNumber === 1 && field.bytes) {
      let modelId = '';
      let modelName = '';
      for (const sub of decodeProtobufFields(field.bytes)) {
        if (sub.fieldNumber === 3 && sub.bytes) modelId = decodeUtf8(sub.bytes);
        if (sub.fieldNumber === 3 && sub.varint !== undefined) modelId = String(sub.varint);
        if (sub.fieldNumber === 19 && sub.bytes) modelName = decodeUtf8(sub.bytes);
      }
      if (modelId && modelName) {
        map.set(modelId, cleanModelDisplayName(modelName));
      }
    }
  }
  return map;
}

/**
 * Decodes an Antigravity `steps.metadata` Protobuf blob:
 * - Usage in field 9 (or retry field 28 -> usage field 2)
 * - input (2, includes cache), total output (3, includes reasoning),
 *   cacheCreate (4), cacheRead (5), reasoning (9), visibleOutput (10)
 * - Dedup keys: responseId (11), providerMsgId (12), msgId (7)
 */
export function decodeAntigravityStepMetadata(
  blob: Uint8Array,
  modelMap: Map<string, string>,
  opts: { sessionId: string; projectKey: string; fallbackTimestampMs: number }
): { dedupKey: string; event: CanonicalUsageEvent } | null {
  try {
    const topFields = decodeProtobufFields(blob);
    let timestampMs = opts.fallbackTimestampMs;
    let usageBlob: Uint8Array | undefined;
    let dedupKey = '';
    let modelHint = 'Gemini 3.1 Pro';

    for (const f of topFields) {
      if (f.fieldNumber === 1 && f.varint) {
        // Handle unix seconds vs milliseconds
        timestampMs = f.varint > 1e12 ? f.varint : f.varint * 1000;
      } else if (f.fieldNumber === 9 && f.bytes) {
        usageBlob = f.bytes;
      } else if (f.fieldNumber === 28 && f.bytes && !usageBlob) {
        for (const retryField of decodeProtobufFields(f.bytes)) {
          if (retryField.fieldNumber === 2 && retryField.bytes) {
            usageBlob = retryField.bytes;
          }
        }
      } else if (f.fieldNumber === 11 && f.bytes) {
        dedupKey = `resp:${decodeUtf8(f.bytes)}`;
      } else if (f.fieldNumber === 12 && f.bytes && !dedupKey) {
        dedupKey = `prov:${decodeUtf8(f.bytes)}`;
      } else if (f.fieldNumber === 7 && f.bytes && !dedupKey) {
        dedupKey = `msg:${decodeUtf8(f.bytes)}`;
      } else if (f.fieldNumber === 3 && f.bytes) {
        const raw = decodeUtf8(f.bytes);
        modelHint = modelMap.get(raw) ?? cleanModelDisplayName(raw);
      }
    }

    if (!usageBlob) return null;

    let rawInput = 0;
    let totalOutput = 0;
    let cacheCreate = 0;
    let cacheRead = 0;
    let reasoning = 0;
    let visibleOutput = 0;

    for (const uf of decodeProtobufFields(usageBlob)) {
      if (uf.varint === undefined) continue;
      if (uf.fieldNumber === 2) rawInput = uf.varint;
      else if (uf.fieldNumber === 3) totalOutput = uf.varint;
      else if (uf.fieldNumber === 4) cacheCreate = uf.varint;
      else if (uf.fieldNumber === 5) cacheRead = uf.varint;
      else if (uf.fieldNumber === 9) reasoning = uf.varint;
      else if (uf.fieldNumber === 10) visibleOutput = uf.varint;
    }

    const effectiveOutput = totalOutput > 0 ? totalOutput : visibleOutput + reasoning;
    if (rawInput + effectiveOutput + cacheRead + cacheCreate === 0) return null;

    // Antigravity input field 2 includes cacheRead + cacheCreate -> derive fresh input cleanly
    const freshInputTokens = Math.max(0, rawInput - cacheRead - cacheCreate);

    return {
      dedupKey: dedupKey || `agy:${opts.sessionId}:${timestampMs}:${rawInput}:${effectiveOutput}`,
      event: {
        agent: 'antigravity',
        sessionId: opts.sessionId,
        timestampMs,
        model: modelHint,
        freshInputTokens,
        cacheReadTokens: cacheRead,
        cacheCreateTokens: cacheCreate,
        outputTokens: effectiveOutput,
        reasoningTokens: reasoning,
        toolsUsed: ['Edit', 'Read'],
        projectKey: opts.projectKey,
        tokenQuality: 'exact',
        timestampQuality: timestampMs === opts.fallbackTimestampMs ? 'file' : 'exact',
      },
    };
  } catch {
    return null;
  }
}

export interface CursorBubbleInput {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly text?: string;
  readonly type?: 'user' | 'assistant' | number;
  readonly model?: string;
  readonly timestampMs?: number;
}

/**
 * Cursor 3-Tier Token Provenance Evaluator:
 * - `exact`: non-zero explicit bubble token counts
 * - `mixed`: context-meter input credit (`promptTokenBreakdown.totalUsedTokens` or `contextTokensUsed`)
 *            + `ceil(chars/4)` output estimation
 * - `estimated`: `ceil(chars/4)` when neither bubble tokens nor context-meter exist
 * Cursor omits local cache buckets -> `cacheReadTokens = 0`, `cacheCreateTokens = 0`.
 */
export function evaluateCursorConversation(params: {
  sessionId: string;
  projectKey: string;
  model?: string;
  sessionTimestampMs: number;
  contextTokensUsed?: number;
  bubbles: readonly CursorBubbleInput[];
}): CanonicalUsageEvent[] {
  const model = cleanModelDisplayName(params.model || 'Claude Sonnet 4.6');
  const hasExplicitBubbleTokens = params.bubbles.some(
    (b) => toSafeInt(b.inputTokens) + toSafeInt(b.outputTokens) > 0
  );

  if (hasExplicitBubbleTokens) {
    return params.bubbles
      .filter((b) => toSafeInt(b.inputTokens) + toSafeInt(b.outputTokens) > 0)
      .map((b) => ({
        agent: 'cursor' as const,
        sessionId: params.sessionId,
        timestampMs: b.timestampMs ?? params.sessionTimestampMs,
        model: b.model ? cleanModelDisplayName(b.model) : model,
        freshInputTokens: toSafeInt(b.inputTokens),
        cacheReadTokens: 0,
        cacheCreateTokens: 0,
        outputTokens: toSafeInt(b.outputTokens),
        reasoningTokens: 0,
        toolsUsed: ['Edit'],
        projectKey: params.projectKey,
        tokenQuality: 'exact' as const,
        timestampQuality: b.timestampMs ? ('exact' as const) : ('session' as const),
      }));
  }

  const assistantChars = params.bubbles
    .filter((b) => b.type === 'assistant' || b.type === 2)
    .reduce((sum, b) => sum + (b.text?.length ?? 0), 0);
  const userChars = params.bubbles
    .filter((b) => b.type === 'user' || b.type === 1)
    .reduce((sum, b) => sum + (b.text?.length ?? 0), 0);

  const estimatedOutput = Math.ceil(assistantChars / 4);
  const contextCredit = toSafeInt(params.contextTokensUsed);

  if (contextCredit > 0) {
    return [
      {
        agent: 'cursor',
        sessionId: params.sessionId,
        timestampMs: params.sessionTimestampMs,
        model,
        freshInputTokens: contextCredit,
        cacheReadTokens: 0,
        cacheCreateTokens: 0,
        outputTokens: estimatedOutput,
        reasoningTokens: 0,
        toolsUsed: ['Edit'],
        projectKey: params.projectKey,
        tokenQuality: 'mixed',
        timestampQuality: 'session',
      },
    ];
  }

  const estimatedInput = Math.ceil(userChars / 4);
  if (estimatedInput + estimatedOutput === 0) return [];

  return [
    {
      agent: 'cursor',
      sessionId: params.sessionId,
      timestampMs: params.sessionTimestampMs,
      model,
      freshInputTokens: estimatedInput,
      cacheReadTokens: 0,
      cacheCreateTokens: 0,
      outputTokens: estimatedOutput,
      reasoningTokens: 0,
      toolsUsed: ['Edit'],
      projectKey: params.projectKey,
      tokenQuality: 'estimated',
      timestampQuality: 'session',
    },
  ];
}

function toSafeInt(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
