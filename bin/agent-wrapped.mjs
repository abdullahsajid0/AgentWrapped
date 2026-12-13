#!/usr/bin/env node

// cli/index.ts
import http from "node:http";
import fs3 from "node:fs";
import os2 from "node:os";
import path3 from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";

// src/core/telemetry/pricing.ts
var MODEL_PRICING_TABLE = [
  {
    pattern: /claude.*opus.*4[.-]?7/i,
    pricing: {
      productName: "Claude Opus 4.7",
      inputPerMillion: 15,
      outputPerMillion: 75,
      cacheReadPerMillion: 1.5,
      cacheWritePerMillion: 18.75
    }
  },
  {
    pattern: /claude.*opus.*4[.-]?6|claude.*opus/i,
    pricing: {
      productName: "Claude Opus 4.6",
      inputPerMillion: 15,
      outputPerMillion: 75,
      cacheReadPerMillion: 1.5,
      cacheWritePerMillion: 18.75
    }
  },
  {
    pattern: /claude.*sonnet.*4[.-]?6/i,
    pricing: {
      productName: "Claude Sonnet 4.6",
      inputPerMillion: 3,
      outputPerMillion: 15,
      cacheReadPerMillion: 0.3,
      cacheWritePerMillion: 3.75
    }
  },
  {
    pattern: /claude.*sonnet.*4[.-]?5|claude.*sonnet/i,
    pricing: {
      productName: "Claude Sonnet 4.5",
      inputPerMillion: 3,
      outputPerMillion: 15,
      cacheReadPerMillion: 0.3,
      cacheWritePerMillion: 3.75
    }
  },
  {
    pattern: /claude.*haiku/i,
    pricing: {
      productName: "Claude Haiku 4.5",
      inputPerMillion: 0.8,
      outputPerMillion: 4,
      cacheReadPerMillion: 0.08,
      cacheWritePerMillion: 1
    }
  },
  {
    pattern: /gpt-5\.3-codex|codex/i,
    pricing: {
      productName: "GPT-5.3 Codex",
      inputPerMillion: 2.5,
      outputPerMillion: 10,
      cacheReadPerMillion: 0.625,
      cacheWritePerMillion: 2.5
    }
  },
  {
    pattern: /gpt-5|o3|o4-mini/i,
    pricing: {
      productName: "GPT-5.2",
      inputPerMillion: 2.5,
      outputPerMillion: 10,
      cacheReadPerMillion: 0.625,
      cacheWritePerMillion: 2.5
    }
  },
  {
    pattern: /gemini.*3\.1.*pro|gemini.*2\.5.*pro|gemini.*pro/i,
    pricing: {
      productName: "Gemini 3.1 Pro",
      inputPerMillion: 2,
      outputPerMillion: 12,
      cacheReadPerMillion: 0.2,
      cacheWritePerMillion: 2
    }
  },
  {
    pattern: /gemini.*3.*flash|gemini.*flash/i,
    pricing: {
      productName: "Gemini 3 Flash",
      inputPerMillion: 0.3,
      outputPerMillion: 1.2,
      cacheReadPerMillion: 0.03,
      cacheWritePerMillion: 0.3
    }
  },
  {
    pattern: /deepseek/i,
    pricing: {
      productName: "DeepSeek R1",
      inputPerMillion: 0.55,
      outputPerMillion: 2.19,
      cacheReadPerMillion: 0.14,
      cacheWritePerMillion: 0.55
    }
  },
  {
    pattern: /qwen/i,
    pricing: {
      productName: "Qwen 3 Coder",
      inputPerMillion: 0.4,
      outputPerMillion: 1.6,
      cacheReadPerMillion: 0.1,
      cacheWritePerMillion: 0.4
    }
  }
];
function cleanModelDisplayName(rawModelId) {
  const cleaned = rawModelId.trim();
  if (!cleaned) return "Unknown Model";
  for (const entry of MODEL_PRICING_TABLE) {
    if (entry.pattern.test(cleaned)) {
      return entry.pricing.productName;
    }
  }
  const stripped = cleaned.replace(/^models\//i, "").replace(/^anthropic\//i, "").replace(/^openai\//i, "").replace(/^google\//i, "").replace(/-\d{8}$/, "").replace(/-preview$/i, "").replace(/-latest$/i, "");
  return stripped.split(/[-_/]+/).filter(Boolean).map((part) => part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)).join(" ");
}

// src/core/telemetry/normalizer.ts
var ProjectRedactor = class {
  constructor() {
    this.map = /* @__PURE__ */ new Map();
    this.counter = 0;
  }
  mask(rawProject, redact) {
    const cleaned = rawProject.trim() || "workspace";
    if (!redact) return cleaned;
    const existing = this.map.get(cleaned);
    if (existing) return existing;
    const label = this.counter < 26 ? `Project ${String.fromCharCode(65 + this.counter)}` : `Project ${this.counter + 1}`;
    this.counter += 1;
    this.map.set(cleaned, label);
    return label;
  }
};
function parseClaudeCodeJsonlLines(lines, opts) {
  const seen = /* @__PURE__ */ new Map();
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.includes("usage") && !line.includes("tool_use")) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const message = obj.message && typeof obj.message === "object" ? obj.message : obj;
    const usage = message.usage ?? obj.usage;
    const tsRaw = typeof obj.timestamp === "string" ? Date.parse(obj.timestamp) : NaN;
    const timestampMs = Number.isFinite(tsRaw) ? tsRaw : opts.fallbackTimestampMs;
    const msgId = typeof message.id === "string" && message.id.trim() ? message.id.trim() : `claude:${timestampMs}`;
    const reqId = typeof obj.requestId === "string" && obj.requestId.trim() ? obj.requestId.trim() : typeof obj.request_id === "string" && obj.request_id.trim() ? obj.request_id.trim() : "";
    const dedupKey = reqId ? `${msgId}:${reqId}` : msgId;
    const toolsInLine = [];
    if (Array.isArray(message.content)) {
      for (const block of message.content) {
        if (block && typeof block === "object") {
          const b = block;
          if (b.type === "tool_use" && typeof b.name === "string" && b.name.trim()) {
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
        const cacheCreationObj = usage.cache_creation && typeof usage.cache_creation === "object" ? usage.cache_creation : void 0;
        const ephemeralSum = toSafeInt(cacheCreationObj?.ephemeral_5m_input_tokens) + toSafeInt(cacheCreationObj?.ephemeral_1h_input_tokens);
        const cacheCreate = Math.max(toSafeInt(usage.cache_creation_input_tokens), ephemeralSum);
        const reasoning = toSafeInt(usage.reasoning_tokens ?? usage.thinking_tokens);
        existing.event = {
          ...existing.event,
          freshInputTokens: Math.max(existing.event.freshInputTokens, freshInput),
          outputTokens: Math.max(existing.event.outputTokens, output),
          cacheReadTokens: Math.max(existing.event.cacheReadTokens, cacheRead),
          cacheCreateTokens: Math.max(existing.event.cacheCreateTokens, cacheCreate),
          reasoningTokens: Math.max(existing.event.reasoningTokens, reasoning)
        };
      }
      continue;
    }
    if (usage) {
      const freshInput = toSafeInt(usage.input_tokens);
      const output = toSafeInt(usage.output_tokens);
      const cacheRead = toSafeInt(usage.cache_read_input_tokens);
      const cacheCreationObj = usage.cache_creation && typeof usage.cache_creation === "object" ? usage.cache_creation : void 0;
      const ephemeralSum = toSafeInt(cacheCreationObj?.ephemeral_5m_input_tokens) + toSafeInt(cacheCreationObj?.ephemeral_1h_input_tokens);
      const cacheCreate = Math.max(toSafeInt(usage.cache_creation_input_tokens), ephemeralSum);
      const reasoning = toSafeInt(usage.reasoning_tokens ?? usage.thinking_tokens);
      if (freshInput + output + cacheRead + cacheCreate > 0) {
        seen.set(dedupKey, {
          event: {
            agent: "claude-code",
            sessionId: opts.sessionId,
            timestampMs,
            model: cleanModelDisplayName(String(message.model ?? obj.model ?? "claude-sonnet-4.6")),
            freshInputTokens: freshInput,
            cacheReadTokens: cacheRead,
            cacheCreateTokens: cacheCreate,
            outputTokens: output,
            reasoningTokens: reasoning,
            projectKey: opts.projectKey,
            tokenQuality: "exact",
            timestampQuality: Number.isFinite(tsRaw) ? "exact" : "file",
            isSubagent: opts.isSubagent
          },
          tools: [...toolsInLine]
        });
      }
      if (Array.isArray(usage.iterations)) {
        usage.iterations.forEach((iter, ordinal) => {
          if (!iter || typeof iter !== "object") return;
          const it = iter;
          const iterKey = `${msgId}:advisor:${ordinal}`;
          if (seen.has(iterKey)) return;
          const iIn = toSafeInt(it.input_tokens);
          const iOut = toSafeInt(it.output_tokens);
          const iRead = toSafeInt(it.cache_read_input_tokens);
          const iCreate = toSafeInt(it.cache_creation_input_tokens);
          if (iIn + iOut + iRead + iCreate > 0) {
            seen.set(iterKey, {
              event: {
                agent: "claude-code",
                sessionId: opts.sessionId,
                timestampMs,
                model: cleanModelDisplayName(String(it.model ?? message.model ?? "claude-sonnet-4.6")),
                freshInputTokens: iIn,
                cacheReadTokens: iRead,
                cacheCreateTokens: iCreate,
                outputTokens: iOut,
                reasoningTokens: 0,
                projectKey: opts.projectKey,
                tokenQuality: "exact",
                timestampQuality: Number.isFinite(tsRaw) ? "exact" : "file",
                isSubagent: true
              },
              tools: []
            });
          }
        });
      }
    }
  }
  return Array.from(seen.values()).map(({ event, tools }) => ({
    ...event,
    toolsUsed: tools
  }));
}
function parseCodexRolloutLines(lines, opts) {
  const events = [];
  let currentModel = "GPT-5.3 Codex";
  let currentProject = opts.projectKey;
  let prevTotal = null;
  let lastOnlyFingerprint = "";
  for (const rawLine of lines) {
    const hasMeta = rawLine.includes("session_meta") || rawLine.includes("turn_context");
    const hasTokenCount = rawLine.includes("event_msg") && rawLine.includes("token_count");
    if (!hasMeta && !hasTokenCount) continue;
    let obj;
    try {
      obj = JSON.parse(rawLine);
    } catch {
      continue;
    }
    const payload = obj.payload && typeof obj.payload === "object" ? obj.payload : obj;
    if (obj.type === "session_meta" || obj.type === "turn_context") {
      if (typeof payload.model === "string" && payload.model.trim()) {
        currentModel = cleanModelDisplayName(payload.model);
      }
      if (typeof payload.cwd === "string" && payload.cwd.trim()) {
        const parts = payload.cwd.split(/[\\/]/).filter(Boolean);
        if (parts.length > 0) currentProject = parts[parts.length - 1];
      }
      continue;
    }
    if (obj.type !== "event_msg" || payload.type !== "token_count") continue;
    const info = payload.info && typeof payload.info === "object" ? payload.info : void 0;
    if (!info) continue;
    const totalRaw = info.total_token_usage && typeof info.total_token_usage === "object" ? info.total_token_usage : void 0;
    const lastRaw = info.last_token_usage && typeof info.last_token_usage === "object" ? info.last_token_usage : void 0;
    let deltaInput = 0;
    let deltaCached = 0;
    let deltaOutput = 0;
    let deltaReasoning = 0;
    if (totalRaw) {
      const cur = {
        input: toSafeInt(totalRaw.input_tokens),
        cached: toSafeInt(totalRaw.cached_input_tokens),
        output: toSafeInt(totalRaw.output_tokens),
        reasoning: toSafeInt(totalRaw.reasoning_output_tokens)
      };
      if (!prevTotal) {
        deltaInput = cur.input;
        deltaCached = cur.cached;
        deltaOutput = cur.output;
        deltaReasoning = cur.reasoning;
      } else if (cur.input < prevTotal.input || cur.output < prevTotal.output) {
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
      lastOnlyFingerprint = "";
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
    const freshInputTokens = Math.max(0, deltaInput - deltaCached);
    const tsRaw = typeof obj.timestamp === "string" ? Date.parse(obj.timestamp) : NaN;
    const timestampMs = Number.isFinite(tsRaw) ? tsRaw : opts.fallbackTimestampMs;
    events.push({
      agent: "codex",
      sessionId: opts.sessionId,
      timestampMs,
      model: currentModel,
      freshInputTokens,
      cacheReadTokens: deltaCached,
      cacheCreateTokens: 0,
      outputTokens: deltaOutput,
      reasoningTokens: deltaReasoning,
      toolsUsed: ["Bash"],
      projectKey: currentProject,
      tokenQuality: "exact",
      timestampQuality: Number.isFinite(tsRaw) ? "exact" : "file"
    });
  }
  return events;
}
function decodeProtobufFields(buf) {
  const fields = [];
  let pos = 0;
  const readVarint = () => {
    let result = 0;
    let shift = 0;
    while (pos < buf.length) {
      const byte = buf[pos++];
      if (shift < 49) {
        result += (byte & 127) * Math.pow(2, shift);
      }
      if ((byte & 128) === 0) return result;
      shift += 7;
      if (shift > 70) return null;
    }
    return null;
  };
  while (pos < buf.length) {
    const tag = readVarint();
    if (tag === null || tag === 0) break;
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag & 7;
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
function decodeUtf8(bytes) {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}
function decodeAntigravityModelMap(blob) {
  const map = /* @__PURE__ */ new Map();
  for (const field of decodeProtobufFields(blob)) {
    if (field.fieldNumber === 1 && field.bytes) {
      let modelId = "";
      let modelName = "";
      for (const sub of decodeProtobufFields(field.bytes)) {
        if (sub.fieldNumber === 3 && sub.bytes) modelId = decodeUtf8(sub.bytes);
        if (sub.fieldNumber === 3 && sub.varint !== void 0) modelId = String(sub.varint);
        if (sub.fieldNumber === 19 && sub.bytes) modelName = decodeUtf8(sub.bytes);
      }
      if (modelId && modelName) {
        map.set(modelId, cleanModelDisplayName(modelName));
      }
    }
  }
  return map;
}
function decodeAntigravityStepMetadata(blob, modelMap, opts) {
  try {
    const topFields = decodeProtobufFields(blob);
    let timestampMs = opts.fallbackTimestampMs;
    let usageBlob;
    let dedupKey = "";
    let modelHint = "Gemini 3.1 Pro";
    for (const f of topFields) {
      if (f.fieldNumber === 1 && f.varint) {
        timestampMs = f.varint > 1e12 ? f.varint : f.varint * 1e3;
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
      if (uf.varint === void 0) continue;
      if (uf.fieldNumber === 2) rawInput = uf.varint;
      else if (uf.fieldNumber === 3) totalOutput = uf.varint;
      else if (uf.fieldNumber === 4) cacheCreate = uf.varint;
      else if (uf.fieldNumber === 5) cacheRead = uf.varint;
      else if (uf.fieldNumber === 9) reasoning = uf.varint;
      else if (uf.fieldNumber === 10) visibleOutput = uf.varint;
    }
    const effectiveOutput = totalOutput > 0 ? totalOutput : visibleOutput + reasoning;
    if (rawInput + effectiveOutput + cacheRead + cacheCreate === 0) return null;
    const freshInputTokens = Math.max(0, rawInput - cacheRead - cacheCreate);
    return {
      dedupKey: dedupKey || `agy:${opts.sessionId}:${timestampMs}:${rawInput}:${effectiveOutput}`,
      event: {
        agent: "antigravity",
        sessionId: opts.sessionId,
        timestampMs,
        model: modelHint,
        freshInputTokens,
        cacheReadTokens: cacheRead,
        cacheCreateTokens: cacheCreate,
        outputTokens: effectiveOutput,
        reasoningTokens: reasoning,
        toolsUsed: ["Edit", "Read"],
        projectKey: opts.projectKey,
        tokenQuality: "exact",
        timestampQuality: timestampMs === opts.fallbackTimestampMs ? "file" : "exact"
      }
    };
  } catch {
    return null;
  }
}
function evaluateCursorConversation(params) {
  const model = cleanModelDisplayName(params.model || "Claude Sonnet 4.6");
  const hasExplicitBubbleTokens = params.bubbles.some(
    (b) => toSafeInt(b.inputTokens) + toSafeInt(b.outputTokens) > 0
  );
  if (hasExplicitBubbleTokens) {
    return params.bubbles.filter((b) => toSafeInt(b.inputTokens) + toSafeInt(b.outputTokens) > 0).map((b) => ({
      agent: "cursor",
      sessionId: params.sessionId,
      timestampMs: b.timestampMs ?? params.sessionTimestampMs,
      model: b.model ? cleanModelDisplayName(b.model) : model,
      freshInputTokens: toSafeInt(b.inputTokens),
      cacheReadTokens: 0,
      cacheCreateTokens: 0,
      outputTokens: toSafeInt(b.outputTokens),
      reasoningTokens: 0,
      toolsUsed: ["Edit"],
      projectKey: params.projectKey,
      tokenQuality: "exact",
      timestampQuality: b.timestampMs ? "exact" : "session"
    }));
  }
  const assistantChars = params.bubbles.filter((b) => b.type === "assistant" || b.type === 2).reduce((sum, b) => sum + (b.text?.length ?? 0), 0);
  const userChars = params.bubbles.filter((b) => b.type === "user" || b.type === 1).reduce((sum, b) => sum + (b.text?.length ?? 0), 0);
  const estimatedOutput = Math.ceil(assistantChars / 4);
  const contextCredit = toSafeInt(params.contextTokensUsed);
  if (contextCredit > 0) {
    return [
      {
        agent: "cursor",
        sessionId: params.sessionId,
        timestampMs: params.sessionTimestampMs,
        model,
        freshInputTokens: contextCredit,
        cacheReadTokens: 0,
        cacheCreateTokens: 0,
        outputTokens: estimatedOutput,
        reasoningTokens: 0,
        toolsUsed: ["Edit"],
        projectKey: params.projectKey,
        tokenQuality: "mixed",
        timestampQuality: "session"
      }
    ];
  }
  const estimatedInput = Math.ceil(userChars / 4);
  if (estimatedInput + estimatedOutput === 0) return [];
  return [
    {
      agent: "cursor",
      sessionId: params.sessionId,
      timestampMs: params.sessionTimestampMs,
      model,
      freshInputTokens: estimatedInput,
      cacheReadTokens: 0,
      cacheCreateTokens: 0,
      outputTokens: estimatedOutput,
      reasoningTokens: 0,
      toolsUsed: ["Edit"],
      projectKey: params.projectKey,
      tokenQuality: "estimated",
      timestampQuality: "session"
    }
  ];
}
function toSafeInt(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

// cli/adapters.ts
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";
import { createHash as createHash2 } from "node:crypto";

// cli/sqliteReader.ts
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
async function openReadOnlyDb(filePath) {
  try {
    const sqlite = await import("node:sqlite");
    try {
      return new sqlite.DatabaseSync(filePath, { readOnly: true });
    } catch {
      const encoded = encodeURI(filePath.replace(/\\/g, "/"));
      return new sqlite.DatabaseSync(`file:${encoded}?immutable=1`, { readOnly: true });
    }
  } catch {
    return null;
  }
}
function hashSession(raw, salt) {
  return createHash("sha256").update(`${salt}:${raw}`).digest("hex").slice(0, 16);
}
async function readAntigravitySqliteDb(dbPath, opts) {
  const db = await openReadOnlyDb(dbPath);
  if (!db) return [];
  const events = [];
  const seenKeys = /* @__PURE__ */ new Set();
  const fallbackMs = fs.existsSync(dbPath) ? fs.statSync(dbPath).mtimeMs : Date.now();
  const sessionId = hashSession(path.basename(dbPath, ".db"), opts.sessionSalt);
  try {
    const modelMap = /* @__PURE__ */ new Map();
    try {
      const metaRows = db.prepare("SELECT data FROM gen_metadata").all();
      for (const row of metaRows) {
        if (row.data instanceof Uint8Array) {
          for (const [k, v] of decodeAntigravityModelMap(row.data)) {
            modelMap.set(k, v);
          }
        }
      }
    } catch {
    }
    try {
      const stepRows = db.prepare("SELECT metadata FROM steps WHERE metadata IS NOT NULL").all();
      for (const row of stepRows) {
        if (!(row.metadata instanceof Uint8Array)) continue;
        const decoded = decodeAntigravityStepMetadata(row.metadata, modelMap, {
          sessionId,
          projectKey: opts.projectKey,
          fallbackTimestampMs: fallbackMs
        });
        if (!decoded) continue;
        if (seenKeys.has(decoded.dedupKey)) continue;
        seenKeys.add(decoded.dedupKey);
        events.push(decoded.event);
      }
    } catch {
    }
  } finally {
    db.close();
  }
  return events;
}
async function readCursorStateDb(dbPath, opts) {
  const db = await openReadOnlyDb(dbPath);
  if (!db) return [];
  const events = [];
  const fallbackMs = fs.existsSync(dbPath) ? fs.statSync(dbPath).mtimeMs : Date.now();
  try {
    const tableCheck = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ItemTable'").get();
    if (!tableCheck) return [];
    const headerRow = db.prepare("SELECT value FROM ItemTable WHERE key = 'composer.composerHeaders'").get() ?? db.prepare("SELECT value FROM ItemTable WHERE key = 'composer.composerData'").get();
    if (!headerRow || typeof headerRow.value !== "string") return [];
    let parsedHeaders;
    try {
      parsedHeaders = JSON.parse(headerRow.value);
    } catch {
      return [];
    }
    const composers = Array.isArray(parsedHeaders.allComposers) ? parsedHeaders.allComposers : [];
    const bubbleStmt = db.prepare("SELECT key, value FROM ItemTable WHERE key LIKE ?");
    for (const comp of composers.slice(0, 500)) {
      const compId = typeof comp.composerId === "string" ? comp.composerId : "";
      if (!compId) continue;
      const createdAt = Number(comp.createdAt ?? comp.lastUpdatedAt ?? fallbackMs);
      const sessionTimestampMs = Number.isFinite(createdAt) && createdAt > 0 ? createdAt : fallbackMs;
      const breakdown = comp.promptTokenBreakdown && typeof comp.promptTokenBreakdown === "object" ? comp.promptTokenBreakdown : void 0;
      const contextTokensUsed = Number(
        breakdown?.totalUsedTokens ?? comp.contextTokensUsed ?? 0
      );
      const bubbleRows = bubbleStmt.all(`bubbleId:${compId}:%`);
      const bubbles = [];
      let detectedModel;
      for (const bRow of bubbleRows) {
        if (typeof bRow.value !== "string") continue;
        try {
          const b = JSON.parse(bRow.value);
          const tc = b.tokenCount && typeof b.tokenCount === "object" ? b.tokenCount : void 0;
          if (!detectedModel && typeof b.modelType === "string") {
            detectedModel = b.modelType;
          }
          bubbles.push({
            inputTokens: Number(tc?.inputTokens ?? 0),
            outputTokens: Number(tc?.outputTokens ?? 0),
            text: typeof b.text === "string" ? b.text : "",
            type: typeof b.type === "number" || typeof b.type === "string" ? b.type : void 0,
            model: typeof b.modelType === "string" ? b.modelType : void 0,
            timestampMs: typeof b.createdAt === "number" ? b.createdAt : void 0
          });
        } catch {
        }
      }
      const convEvents = evaluateCursorConversation({
        sessionId: hashSession(compId, opts.sessionSalt),
        projectKey: opts.projectKey,
        model: detectedModel,
        sessionTimestampMs,
        contextTokensUsed,
        bubbles
      });
      events.push(...convEvents);
    }
  } finally {
    db.close();
  }
  return events;
}

// cli/adapters.ts
function hashId(raw, salt) {
  return createHash2("sha256").update(`${salt}:${raw}`).digest("hex").slice(0, 16);
}
function walkFiles(dir, matcher, maxFiles = 2e3) {
  const results = [];
  if (!dir || !fs2.existsSync(dir)) return results;
  const stack = [dir];
  while (stack.length > 0 && results.length < maxFiles) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs2.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path2.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && matcher(full)) {
        results.push(full);
      }
    }
  }
  return results;
}
var claudeCodeAdapter = {
  id: "claude-code",
  displayName: "Claude Code",
  async discoverSources(env, platform) {
    const home = os.homedir();
    const candidates = [
      env.CLAUDE_CONFIG_DIR ? path2.join(env.CLAUDE_CONFIG_DIR, "projects") : "",
      path2.join(home, ".claude", "projects"),
      path2.join(home, ".config", "claude", "projects"),
      platform === "darwin" ? path2.join(home, "Library", "Application Support", "Claude", "local-agent-mode-sessions") : platform === "win32" ? path2.join(env.APPDATA || path2.join(home, "AppData", "Roaming"), "Claude", "local-agent-mode-sessions") : path2.join(home, ".config", "Claude", "local-agent-mode-sessions")
    ].filter(Boolean);
    const files = /* @__PURE__ */ new Set();
    for (const root of candidates) {
      for (const f of walkFiles(root, (p) => p.endsWith(".jsonl"))) {
        files.add(f);
      }
    }
    return Array.from(files);
  },
  async *parse(sources, opts) {
    for (const file of sources) {
      let raw;
      try {
        raw = fs2.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const statMs = fs2.statSync(file).mtimeMs;
      const isSubagent = file.includes(`${path2.sep}subagents${path2.sep}`);
      const rawProject = path2.basename(path2.dirname(file));
      const projectKey = opts.redactor.mask(rawProject, opts.redactProjects);
      const events = parseClaudeCodeJsonlLines(raw.split(/\r?\n/), {
        sessionId: hashId(path2.basename(file, ".jsonl"), opts.sessionSalt),
        projectKey,
        fallbackTimestampMs: statMs,
        isSubagent
      });
      for (const ev of events) {
        if (ev.timestampMs >= opts.sinceMs && ev.timestampMs <= opts.untilMs) {
          yield ev;
        }
      }
    }
  },
  getCoverageNotes() {
    return {
      retentionWarning: "CLI deletes transcripts older than 30 days by default (cleanupPeriodDays: 30).",
      qualitySummary: "Exact token & cache counts (deduplicated by message.id)"
    };
  }
};
var codexAdapter = {
  id: "codex",
  displayName: "OpenAI Codex CLI",
  async discoverSources(env) {
    const home = os.homedir();
    const codexHome = env.CODEX_HOME || path2.join(home, ".codex");
    const activeDir = path2.join(codexHome, "sessions");
    const archivedDir = path2.join(codexHome, "archived_sessions");
    const byRelBase = /* @__PURE__ */ new Map();
    const addFromRoot = (root, isPrimary) => {
      for (const full of walkFiles(root, (p) => p.endsWith(".jsonl"))) {
        const rel = path2.relative(root, full).replace(/\.jsonl$/, "");
        if (isPrimary || !byRelBase.has(rel)) {
          byRelBase.set(rel, full);
        }
      }
    };
    addFromRoot(activeDir, true);
    addFromRoot(archivedDir, false);
    return Array.from(byRelBase.values());
  },
  async *parse(sources, opts) {
    for (const file of sources) {
      let raw;
      try {
        raw = fs2.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const statMs = fs2.statSync(file).mtimeMs;
      const defaultProject = opts.redactor.mask("codex-session", opts.redactProjects);
      const events = parseCodexRolloutLines(raw.split(/\r?\n/), {
        sessionId: hashId(path2.basename(file, ".jsonl"), opts.sessionSalt),
        projectKey: defaultProject,
        fallbackTimestampMs: statMs
      });
      for (const ev of events) {
        if (ev.timestampMs >= opts.sinceMs && ev.timestampMs <= opts.untilMs) {
          yield {
            ...ev,
            projectKey: opts.redactor.mask(ev.projectKey, opts.redactProjects)
          };
        }
      }
    }
  },
  getCoverageNotes() {
    return {
      qualitySummary: "Exact incremental deltas (nested cached input subtracted from fresh input)"
    };
  }
};
var antigravityAdapter = {
  id: "antigravity",
  displayName: "Google Antigravity",
  async discoverSources(env) {
    const home = os.homedir();
    const roots = [
      env.ANTIGRAVITY_CONVERSATIONS_DIR || path2.join(home, ".gemini", "antigravity", "conversations"),
      env.AGY_CONVERSATIONS_DIR || path2.join(home, ".gemini", "antigravity-cli", "conversations"),
      path2.join(home, ".t3", "userdata", "providers", "antigravity")
    ];
    const files = [];
    for (const r of roots) {
      files.push(...walkFiles(r, (p) => p.endsWith(".db")));
    }
    return files;
  },
  async *parse(sources, opts) {
    for (const dbPath of sources) {
      const projectKey = opts.redactor.mask(path2.basename(path2.dirname(dbPath)), opts.redactProjects);
      const events = await readAntigravitySqliteDb(dbPath, {
        projectKey,
        sessionSalt: opts.sessionSalt
      });
      for (const ev of events) {
        if (ev.timestampMs >= opts.sinceMs && ev.timestampMs <= opts.untilMs) {
          yield ev;
        }
      }
    }
  },
  getCoverageNotes() {
    return {
      retentionWarning: "Exact on .db SQLite trajectories; older encrypted .pb logs require sidecar export.",
      qualitySummary: "Exact on .db Protobuf wire blobs (cache & reasoning normalized)"
    };
  }
};
var cursorAdapter = {
  id: "cursor",
  displayName: "Cursor",
  async discoverSources(env, platform) {
    const home = os.homedir();
    const candidates = [
      platform === "darwin" ? path2.join(home, "Library", "Application Support", "Cursor", "User", "globalStorage", "state.vscdb") : platform === "win32" ? path2.join(env.APPDATA || path2.join(home, "AppData", "Roaming"), "Cursor", "User", "globalStorage", "state.vscdb") : path2.join(home, ".config", "Cursor", "User", "globalStorage", "state.vscdb")
    ];
    return candidates.filter((p) => fs2.existsSync(p));
  },
  async *parse(sources, opts) {
    for (const dbPath of sources) {
      const projectKey = opts.redactor.mask("cursor-workspace", opts.redactProjects);
      const events = await readCursorStateDb(dbPath, {
        projectKey,
        sessionSalt: opts.sessionSalt
      });
      for (const ev of events) {
        if (ev.timestampMs >= opts.sinceMs && ev.timestampMs <= opts.untilMs) {
          yield ev;
        }
      }
    }
  },
  getCoverageNotes() {
    return {
      retentionWarning: "Cursor state.vscdb omits local cache metrics; uses context-meter / char estimation when bubbles log {0,0}.",
      qualitySummary: "Mixed / Estimated provenance (excluded from Cache Hit Rate denominator)"
    };
  }
};
function createGenericJsonlAdapter(config) {
  return {
    id: config.id,
    displayName: config.displayName,
    async discoverSources(env, platform) {
      const home = os.homedir();
      const files = /* @__PURE__ */ new Set();
      for (const root of config.getRoots(env, platform, home)) {
        for (const f of walkFiles(root, (p) => p.endsWith(".jsonl") || p.endsWith(".json"))) {
          files.add(f);
        }
      }
      return Array.from(files);
    },
    async *parse(sources, opts) {
      for (const file of sources) {
        let raw;
        try {
          raw = fs2.readFileSync(file, "utf8");
        } catch {
          continue;
        }
        const statMs = fs2.statSync(file).mtimeMs;
        const lines = file.endsWith(".jsonl") ? raw.split(/\r?\n/) : [raw];
        const projectKey = opts.redactor.mask(path2.basename(path2.dirname(file)), opts.redactProjects);
        const sessionId = hashId(path2.basename(file), opts.sessionSalt);
        let turnIdx = 0;
        for (const line of lines) {
          if (!line.includes("token") && !line.includes("usage")) continue;
          let obj;
          try {
            obj = JSON.parse(line);
          } catch {
            continue;
          }
          const msg = obj.message && typeof obj.message === "object" ? obj.message : void 0;
          const usage = msg?.usage ?? obj.tokens ?? obj.usage;
          if (!usage || typeof usage !== "object") continue;
          const input = Math.max(0, Number(usage.input_tokens ?? usage.input ?? usage.prompt_tokens ?? 0) || 0);
          const output = Math.max(0, Number(usage.output_tokens ?? usage.output ?? usage.completion_tokens ?? 0) || 0);
          const cacheRead = Math.max(0, Number(usage.cache_read_input_tokens ?? usage.cached_input_tokens ?? usage.cached ?? 0) || 0);
          const cacheCreate = Math.max(0, Number(usage.cache_creation_input_tokens ?? usage.cacheCreationTokens ?? 0) || 0);
          const reasoning = Math.max(0, Number(usage.reasoning_output_tokens ?? usage.thoughts ?? 0) || 0);
          if (input + output + cacheRead + cacheCreate + reasoning === 0) continue;
          const ts = typeof obj.timestamp === "string" ? Date.parse(obj.timestamp) : NaN;
          const timestampMs = Number.isFinite(ts) ? ts : statMs;
          if (timestampMs < opts.sinceMs || timestampMs > opts.untilMs) continue;
          turnIdx += 1;
          yield {
            agent: config.id,
            sessionId,
            turnId: `${sessionId}-${turnIdx}`,
            timestampMs,
            model: String(msg?.model ?? obj.model ?? `${config.id}-model`),
            projectKey,
            freshInputTokens: Math.max(0, input - cacheRead),
            outputTokens: output,
            cacheReadTokens: cacheRead,
            cacheCreateTokens: cacheCreate,
            reasoningTokens: reasoning,
            toolsUsed: [],
            isSubagent: false,
            tokenQuality: config.id === "windsurf" ? "estimated" : "exact",
            timestampQuality: Number.isFinite(ts) ? "exact" : "file"
          };
        }
      }
    },
    getCoverageNotes() {
      return {
        qualitySummary: config.id === "windsurf" ? "Estimated from local JSON/JSONL logs" : "Exact token counts from local JSON/JSONL logs"
      };
    }
  };
}
var geminiCliAdapter = createGenericJsonlAdapter({
  id: "gemini-cli",
  displayName: "Gemini CLI",
  getRoots: (_env, _platform, home) => [path2.join(home, ".gemini", "tmp")]
});
var windsurfAdapter = createGenericJsonlAdapter({
  id: "windsurf",
  displayName: "Windsurf",
  getRoots: (_env, _platform, home) => [path2.join(home, ".codeium", "windsurf")]
});
var opencodeAdapter = createGenericJsonlAdapter({
  id: "opencode",
  displayName: "OpenCode",
  getRoots: (_env, _platform, home) => [path2.join(home, ".local", "share", "opencode")]
});
var TIER_1_ADAPTERS = [
  claudeCodeAdapter,
  codexAdapter,
  antigravityAdapter,
  cursorAdapter,
  geminiCliAdapter,
  windsurfAdapter,
  opencodeAdapter
];

// cli/index.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
var DIST_DIR = path3.resolve(__dirname, "..", "dist");
function parseFlags(argv) {
  const help = argv.includes("--help") || argv.includes("-h");
  const yearIdx = argv.indexOf("--year");
  const year = yearIdx !== -1 && argv[yearIdx + 1] ? Number(argv[yearIdx + 1]) || 2026 : 2026;
  const sinceIdx = argv.indexOf("--since");
  const untilIdx = argv.indexOf("--until");
  const outIdx = argv.indexOf("--out");
  const agentsIdx = argv.indexOf("--agents");
  const sinceMs = sinceIdx !== -1 && argv[sinceIdx + 1] ? Date.parse(argv[sinceIdx + 1]) || Date.UTC(year, 0, 1) : Date.UTC(year, 0, 1);
  const untilMs = untilIdx !== -1 && argv[untilIdx + 1] ? Date.parse(argv[untilIdx + 1]) || Date.UTC(year, 11, 31, 23, 59, 59) : Date.UTC(year, 11, 31, 23, 59, 59);
  let agentsFilter = null;
  if (agentsIdx !== -1 && argv[agentsIdx + 1]) {
    const parsed = argv[agentsIdx + 1].split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (parsed.length > 0) agentsFilter = new Set(parsed);
  }
  return {
    help,
    year,
    sinceMs,
    untilMs,
    redact: !argv.includes("--no-redact"),
    noCost: argv.includes("--no-cost"),
    jsonOut: argv.includes("--json"),
    htmlOut: argv.includes("--html"),
    openBrowser: !argv.includes("--no-open"),
    outFile: outIdx !== -1 ? argv[outIdx + 1] : void 0,
    agentsFilter
  };
}
function printHelp() {
  console.log(`
AgentWrapped 2026 \u2014 100% Local AI Agents Wrapped Scanner
Repo: https://github.com/abdullahsajid0/AgentWrapped

Usage:
  npx @abdullahsajid0/agent-wrap@latest [options]

Options:
  --year <YYYY>         Target calendar year (default: 2026)
  --agents <list>       Comma-separated agents (claude-code,codex,antigravity,cursor,gemini-cli,windsurf,opencode)
  --since <YYYY-MM-DD>  Custom start date
  --until <YYYY-MM-DD>  Custom end date
  --no-redact           Keep workspace folder names instead of Project A, Project B
  --no-cost             Hide API-equivalent USD values
  --out <path>          Write sanitized JSON summary to a specific path and exit
  --json                Print sanitized JSON summary to stdout and exit
  --no-open             Do not auto-open the browser preview
  -h, --help            Show this help message
`);
}
function resolveDefaultOutputPath(year) {
  const home = os2.homedir();
  const candidates = [
    path3.join(home, "Desktop"),
    path3.join(home, "OneDrive", "Desktop"),
    process.cwd(),
    home
  ];
  for (const dir of candidates) {
    try {
      if (fs3.existsSync(dir) && fs3.statSync(dir).isDirectory()) {
        return path3.join(dir, `my-${year}-wrapped.json`);
      }
    } catch {
    }
  }
  return path3.resolve(`my-${year}-wrapped.json`);
}
function toSessionRecord(ev, idx) {
  const reasoning = Math.max(0, ev.reasoningTokens);
  const visibleOutput = reasoning > 0 && ev.outputTokens >= reasoning ? ev.outputTokens - reasoning : ev.outputTokens;
  return {
    id: `local-${ev.agent}-${idx}`,
    sourceId: "local-cli-scan",
    agent: ev.agent,
    model: ev.model,
    timestamp: new Date(ev.timestampMs).toISOString(),
    // Total input tokens = fresh input + cache read + cache creation (matches Anthropic / ccusage accounting)
    inputTokens: ev.freshInputTokens + ev.cacheReadTokens + ev.cacheCreateTokens,
    outputTokens: visibleOutput,
    cacheCreationTokens: ev.cacheCreateTokens,
    cachedTokens: ev.cacheReadTokens,
    reasoningTokens: reasoning,
    sessions: 1,
    toolCalls: Math.max(1, ev.toolsUsed.length),
    project: ev.projectKey
  };
}
function openUrlInBrowser(url) {
  const platform = process.platform;
  if (platform === "darwin") {
    execFile("open", [url], () => {
    });
  } else if (platform === "win32") {
    execFile("cmd", ["/c", "start", "", url], () => {
    });
  } else {
    execFile("xdg-open", [url], () => {
    });
  }
}
function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function formatCompact(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}
function renderFallbackLocalPage(opts) {
  const totalTokens = opts.records.reduce(
    (sum, r) => sum + r.inputTokens + r.outputTokens + r.reasoningTokens,
    0
  );
  const byAgent = /* @__PURE__ */ new Map();
  const activeDays = /* @__PURE__ */ new Set();
  for (const r of opts.records) {
    const t = r.inputTokens + r.outputTokens + r.reasoningTokens;
    byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + t);
    activeDays.add(r.timestamp.slice(0, 10));
  }
  const agentRows = Array.from(byAgent.entries()).sort((a, b) => b[1] - a[1]).map(
    ([agent, tok]) => `<div class="row"><span>${escapeHtml(agent)}</span><strong>${escapeHtml(formatCompact(tok))} tokens</strong></div>`
  ).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AgentWrapped ${opts.year} \u2014 Local Loopback Summary</title>
<style>
  body { margin:0; font-family: ui-sans-serif, system-ui, sans-serif; background:#F7F4EE; color:#181715; }
  .wrap { max-width: 720px; margin: 48px auto; padding: 32px; background:#fff; border:1px solid #e5e0d5; border-radius:14px; }
  .kicker { font-family: ui-monospace, Menlo, monospace; font-size:12px; color:#1B365D; letter-spacing:0.08em; text-transform:uppercase; }
  h1 { font-family: Georgia, serif; font-size:44px; margin:12px 0 6px; color:#1B365D; }
  p { color:#57534E; font-size:14px; line-height:1.6; }
  .grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:24px 0; padding:16px 0; border-top:1px solid #e7e5e4; border-bottom:1px solid #e7e5e4; }
  .stat span { display:block; font-size:12px; color:#78716C; }
  .stat strong { font-family: ui-monospace, Menlo, monospace; font-size:22px; }
  .rows { margin:16px 0 24px; }
  .row { display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed #e7e5e4; font-family: ui-monospace, Menlo, monospace; font-size:13px; }
  .actions { display:flex; flex-wrap:wrap; gap:10px; }
  button, a.btn { cursor:pointer; border-radius:8px; padding:10px 16px; font-size:13px; font-weight:600; text-decoration:none; border:1px solid #d6d3d1; background:#fff; color:#181715; }
  button.primary { background:#1B365D; color:#F7F4EE; border-color:#1B365D; }
  code { font-family: ui-monospace, Menlo, monospace; background:#FBF9F4; padding:2px 6px; border-radius:4px; font-size:12px; }
</style>
</head>
<body>
  <main class="wrap">
    <div class="kicker">AgentWrapped ${opts.year} \xB7 127.0.0.1 Loopback Only \xB7 Zero Cloud Upload</div>
    <h1>${escapeHtml(formatCompact(totalTokens))} tokens</h1>
    <p>Sanitized local telemetry saved to <code>${escapeHtml(opts.savedPath)}</code>. Drop this JSON file into AgentWrapped 2026 (<strong>Upload JSON</strong>) to unlock your full 8-slide Wrapped and shareable posters.</p>
    <div class="grid">
      <div class="stat"><span>Turns Scanned</span><strong>${opts.records.length.toLocaleString("en-US")}</strong></div>
      <div class="stat"><span>Active Days</span><strong>${activeDays.size}</strong></div>
      <div class="stat"><span>Agents Found</span><strong>${byAgent.size}</strong></div>
    </div>
    <div class="rows">${agentRows || "<p>No local 2026 agent logs found in default folders.</p>"}</div>
    <div class="actions">
      <button class="primary" id="dlBtn">Download my-${opts.year}-wrapped.json</button>
      <a class="btn" href="https://github.com/abdullahsajid0/AgentWrapped" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
    </div>
  </main>
  <script>
    const hash = window.location.hash;
    const m = hash.match(/^#token=([a-f0-9]{32,128})$/i);
    const token = m ? m[1] : '';
    if (token) history.replaceState(null, '', window.location.pathname);
    document.getElementById('dlBtn').addEventListener('click', async () => {
      const res = await fetch('/api/local-summary', { headers: { 'X-AgentPass-Token': token } });
      if (!res.ok) return;
      const text = await res.text();
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-${opts.year}-wrapped.json';
      a.click();
      URL.revokeObjectURL(url);
    });
  </script>
</body>
</html>`;
}
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2"
};
async function run() {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }
  const redactor = new ProjectRedactor();
  const sessionSalt = randomBytes(16).toString("hex");
  const allEvents = [];
  const activeAdapters = flags.agentsFilter ? TIER_1_ADAPTERS.filter((a) => flags.agentsFilter.has(a.id)) : TIER_1_ADAPTERS;
  const useColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
  const c = {
    bold: (s) => useColor ? `\x1B[1m${s}\x1B[0m` : s,
    dim: (s) => useColor ? `\x1B[2m${s}\x1B[0m` : s,
    green: (s) => useColor ? `\x1B[32m${s}\x1B[0m` : s,
    cyan: (s) => useColor ? `\x1B[36m${s}\x1B[0m` : s,
    yellow: (s) => useColor ? `\x1B[33m${s}\x1B[0m` : s
  };
  if (!flags.jsonOut) {
    console.log("");
    console.log(c.bold(`  AgentWrapped ${flags.year}`) + c.dim("  \xB7  100% Local AI Coding Agent Scanner"));
    console.log(c.dim("  Read-only scan \xB7 Prompts, code diffs, and API keys never leave your device\n"));
  }
  let grandTotalTokens = 0;
  let activeAgentCount = 0;
  const activeDaySet = /* @__PURE__ */ new Set();
  for (const adapter of activeAdapters) {
    const sources = await adapter.discoverSources(process.env, process.platform);
    let count = 0;
    let agentTokens = 0;
    for await (const ev of adapter.parse(sources, {
      sinceMs: flags.sinceMs,
      untilMs: flags.untilMs,
      redactProjects: flags.redact,
      redactor,
      sessionSalt
    })) {
      allEvents.push(ev);
      count += 1;
      agentTokens += ev.freshInputTokens + ev.cacheReadTokens + ev.cacheCreateTokens + ev.outputTokens;
      activeDaySet.add(new Date(ev.timestampMs).toISOString().slice(0, 10));
    }
    grandTotalTokens += agentTokens;
    if (count > 0) activeAgentCount += 1;
    if (!flags.jsonOut) {
      const badge = count > 0 ? c.green("\u25CF") : c.dim("\u25CB");
      const name = count > 0 ? c.bold(adapter.displayName.padEnd(20)) : c.dim(adapter.displayName.padEnd(20));
      const turns = `${String(count).padStart(6)} turns`;
      const tokStr = count > 0 ? formatCompact(agentTokens).padStart(8) : "       \u2014";
      const srcStr = `${sources.length} ${sources.length === 1 ? "source" : "sources"}`;
      const row = `  ${badge} ${name}  ${turns}  ${tokStr}  ${c.dim(`(${srcStr})`)}`;
      console.log(count > 0 ? row : c.dim(row));
    }
  }
  const records = allEvents.map(toSessionRecord);
  const payload = {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    year: flags.year,
    redacted: flags.redact,
    noCost: flags.noCost,
    recordCount: records.length,
    records
  };
  if (flags.jsonOut) {
    const outJson = JSON.stringify(payload, null, 2);
    if (flags.outFile) {
      fs3.writeFileSync(flags.outFile, outJson, "utf8");
    } else {
      process.stdout.write(outJson + "\n");
    }
    return;
  }
  console.log("");
  if (records.length > 0) {
    console.log(
      `  ${c.cyan("Summary:")} ${c.bold(formatCompact(grandTotalTokens))} tokens across ${c.bold(String(activeDaySet.size))} active days and ${c.bold(String(activeAgentCount))} ${activeAgentCount === 1 ? "agent" : "agents"}`
    );
  } else {
    console.log(c.yellow(`  No ${flags.year} agent logs found in default local folders.`));
  }
  if (flags.outFile) {
    fs3.writeFileSync(flags.outFile, JSON.stringify(payload, null, 2), "utf8");
    console.log(`  ${c.dim("Saved JSON:")} ${flags.outFile}
`);
    return;
  }
  const savedPath = resolveDefaultOutputPath(flags.year);
  fs3.writeFileSync(savedPath, JSON.stringify(payload, null, 2), "utf8");
  console.log(`  ${c.dim("Saved JSON:")} ${savedPath}`);
  if (flags.htmlOut || !flags.openBrowser) {
    console.log(c.dim("  Drop this file into AgentWrapped 2026 (Upload) to view your Wrapped.\n"));
    return;
  }
  const hasBuiltWebApp = fs3.existsSync(path3.join(DIST_DIR, "index.html"));
  const fallbackHtml = hasBuiltWebApp ? "" : renderFallbackLocalPage({ year: flags.year, savedPath, records });
  const runToken = randomBytes(24).toString("hex");
  const expectedBuf = Buffer.from(runToken, "utf8");
  let idleTimer = null;
  const resetIdle = (server2) => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      console.log("\nIdle timeout reached. Shutting down local loopback preview.");
      server2.close();
    }, 15 * 60 * 1e3);
  };
  const server = http.createServer((req, res) => {
    resetIdle(server);
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    if (reqUrl.pathname === "/api/local-summary") {
      const provided = String(req.headers["x-agentpass-token"] || "");
      const providedBuf = Buffer.from(provided, "utf8");
      if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized local token" }));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      });
      res.end(JSON.stringify(payload));
      return;
    }
    if (!hasBuiltWebApp) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fallbackHtml);
      return;
    }
    const cleanRel = reqUrl.pathname === "/" ? "index.html" : reqUrl.pathname.replace(/^\/+/, "");
    const resolved = path3.resolve(DIST_DIR, cleanRel);
    const isInside = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path3.sep);
    const targetFile = isInside && fs3.existsSync(resolved) && fs3.statSync(resolved).isFile() ? resolved : path3.join(DIST_DIR, "index.html");
    const ext = path3.extname(targetFile).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs3.createReadStream(targetFile).pipe(res);
  });
  server.listen(0, "127.0.0.1", () => {
    const addr = server.address();
    if (!addr || typeof addr === "string") return;
    const url = `http://127.0.0.1:${addr.port}/#token=${runToken}`;
    console.log(`
  ${c.green("Opening Wrapped in your browser:")}`);
    console.log(`  ${c.cyan(url)}
`);
    console.log(c.dim("  Localhost only (127.0.0.1) \xB7 Press Ctrl+C to stop preview.\n"));
    resetIdle(server);
    openUrlInBrowser(url);
  });
  process.on("SIGINT", () => {
    server.close(() => process.exit(0));
  });
}
run().catch((err) => {
  console.error("AgentWrapped local scan failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
