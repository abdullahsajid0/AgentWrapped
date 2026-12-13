import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePricingTableSanity,
  cleanModelDisplayName,
  computeApiEquivalentCost,
  parseClaudeCodeJsonlLines,
  parseCodexRolloutLines,
  decodeAntigravityModelMap,
  decodeAntigravityStepMetadata,
  evaluateCursorConversation,
  ProjectRedactor,
  buildIntegrityReport,
} from './index';
import type { SessionRecord } from '../models/domain';

function encodeVarint(value: number): number[] {
  const out: number[] = [];
  let v = value;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v & 0x7f);
  return out;
}

function encodeVarintField(fieldNum: number, val: number): number[] {
  return [...encodeVarint((fieldNum << 3) | 0), ...encodeVarint(val)];
}

function encodeBytesField(fieldNum: number, data: Uint8Array | number[]): number[] {
  const bytes = data instanceof Uint8Array ? Array.from(data) : data;
  return [...encodeVarint((fieldNum << 3) | 2), ...encodeVarint(bytes.length), ...bytes];
}

function encodeStringField(fieldNum: number, str: string): number[] {
  return encodeBytesField(fieldNum, new TextEncoder().encode(str));
}

describe('Telemetry Core (Blueprint Compliance)', () => {
  it('validates offline pricing table sanity and strips noisy model snapshot IDs', () => {
    assert.equal(validatePricingTableSanity(), true);
    assert.equal(cleanModelDisplayName('claude-sonnet-4-6-20260514'), 'Claude Sonnet 4.6');
    assert.equal(cleanModelDisplayName('models/gemini-3.1-pro-preview'), 'Gemini 3.1 Pro');
    const { costUsd, cacheSavingsUsd } = computeApiEquivalentCost({
      model: 'claude-opus-4-6',
      freshInputTokens: 1_000_000,
      cacheReadTokens: 2_000_000,
      cacheCreateTokens: 0,
      outputTokens: 100_000,
    });
    // Fresh: $15, Cache Read: $3, Output: $7.50 => $25.50; Savings: 2M * ($15 - $1.50) = $27
    assert.equal(Number(costUsd.toFixed(2)), 25.5);
    assert.equal(Number(cacheSavingsUsd.toFixed(2)), 27.0);
  });

  it('deduplicates streamed Claude Code turns by message.id while merging tool_use names', () => {
    const lines = [
      JSON.stringify({
        timestamp: '2026-12-01T14:00:00Z',
        message: {
          id: 'msg_dup_1',
          model: 'claude-sonnet-4-6',
          usage: {
            input_tokens: 1200,
            output_tokens: 400,
            cache_read_input_tokens: 18000,
            cache_creation: { ephemeral_5m_input_tokens: 3000, ephemeral_1h_input_tokens: 2000 },
          },
          content: [{ type: 'tool_use', name: 'Read' }],
        },
      }),
      JSON.stringify({
        timestamp: '2026-12-01T14:00:02Z',
        message: {
          id: 'msg_dup_1',
          model: 'claude-sonnet-4-6',
          usage: {
            input_tokens: 1200,
            output_tokens: 400,
            cache_read_input_tokens: 18000,
          },
          content: [{ type: 'tool_use', name: 'Edit' }],
        },
      }),
    ];

    const events = parseClaudeCodeJsonlLines(lines, {
      sessionId: 'sess-1',
      projectKey: 'Project A',
      fallbackTimestampMs: Date.UTC(2026, 11, 1),
    });

    assert.equal(events.length, 1);
    assert.equal(events[0].freshInputTokens, 1200);
    assert.equal(events[0].cacheCreateTokens, 5000); // max(0, 3000 + 2000)
    assert.deepEqual(events[0].toolsUsed, ['Read', 'Edit']);
  });

  it('computes Codex cumulative deltas, handles rollbacks, and subtracts nested cached input', () => {
    const lines = [
      JSON.stringify({ type: 'session_meta', payload: { model: 'gpt-5.3-codex', cwd: '/Users/dev/billing' } }),
      // Turn 1: cumulative input=10000 (cached=8000) => fresh=2000
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-12-05T10:00:00Z',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 10000, cached_input_tokens: 8000, output_tokens: 500, reasoning_output_tokens: 100 },
          },
        },
      }),
      // Turn 2: cumulative input=15000 (cached=12000) => delta input=5000, delta cached=4000 => fresh=1000
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-12-05T10:05:00Z',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 900, reasoning_output_tokens: 200 },
          },
        },
      }),
      // Turn 3: rollback (total drops below previous) -> falls back to last_token_usage
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-12-05T10:10:00Z',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 4000, cached_input_tokens: 2000, output_tokens: 300, reasoning_output_tokens: 50 },
            last_token_usage: { input_tokens: 3000, cached_input_tokens: 2000, output_tokens: 250, reasoning_output_tokens: 50 },
          },
        },
      }),
    ];

    const events = parseCodexRolloutLines(lines, {
      sessionId: 'codex-1',
      projectKey: 'Project A',
      fallbackTimestampMs: Date.UTC(2026, 11, 5),
    });

    assert.equal(events.length, 3);
    assert.equal(events[0].freshInputTokens, 2000);
    assert.equal(events[0].cacheReadTokens, 8000);
    assert.equal(events[1].freshInputTokens, 1000);
    assert.equal(events[1].cacheReadTokens, 4000);
    assert.equal(events[1].outputTokens, 400);
    assert.equal(events[2].freshInputTokens, 1000); // 3000 - 2000 from rollback last_token_usage
    assert.equal(events[2].projectKey, 'billing');
  });

  it('decodes Antigravity Protobuf gen_metadata and steps.metadata without native dependencies', () => {
    // Build gen_metadata: field 1 -> { field 3: "m1", field 19: "gemini-3.1-pro" }
    const modelEntry = [...encodeStringField(3, 'm1'), ...encodeStringField(19, 'gemini-3.1-pro')];
    const genMetaBlob = new Uint8Array(encodeBytesField(1, modelEntry));
    const modelMap = decodeAntigravityModelMap(genMetaBlob);
    assert.equal(modelMap.get('m1'), 'Gemini 3.1 Pro');

    // Build step metadata: ts=1796500000, model="m1", responseId="resp_99", usage field 9:
    // input(2)=20000 (includes cache), output(3)=1500, cacheCreate(4)=2000, cacheRead(5)=14000, reasoning(9)=500
    const usageBlob = [
      ...encodeVarintField(2, 20000),
      ...encodeVarintField(3, 1500),
      ...encodeVarintField(4, 2000),
      ...encodeVarintField(5, 14000),
      ...encodeVarintField(9, 500),
    ];
    const stepMetaBlob = new Uint8Array([
      ...encodeVarintField(1, 1796500000),
      ...encodeStringField(3, 'm1'),
      ...encodeStringField(11, 'resp_99'),
      ...encodeBytesField(9, usageBlob),
    ]);

    const decoded = decodeAntigravityStepMetadata(stepMetaBlob, modelMap, {
      sessionId: 'agy-1',
      projectKey: 'Project A',
      fallbackTimestampMs: Date.UTC(2026, 11, 1),
    });

    assert.ok(decoded);
    assert.equal(decoded.dedupKey, 'resp:resp_99');
    assert.equal(decoded.event.model, 'Gemini 3.1 Pro');
    assert.equal(decoded.event.freshInputTokens, 4000); // 20000 - 14000 - 2000
    assert.equal(decoded.event.cacheReadTokens, 14000);
    assert.equal(decoded.event.cacheCreateTokens, 2000);
    assert.equal(decoded.event.outputTokens, 1500);
    assert.equal(decoded.event.reasoningTokens, 500);
  });

  it('applies Cursor 3-tier provenance (exact -> mixed -> estimated)', () => {
    // Tier 2: {0,0} per bubble but contextTokensUsed present => mixed
    const mixed = evaluateCursorConversation({
      sessionId: 'cur-1',
      projectKey: 'Project A',
      sessionTimestampMs: Date.UTC(2026, 11, 1),
      contextTokensUsed: 42000,
      bubbles: [
        { type: 'user', inputTokens: 0, outputTokens: 0, text: 'Refactor auth middleware' },
        { type: 'assistant', inputTokens: 0, outputTokens: 0, text: 'a'.repeat(400) },
      ],
    });
    assert.equal(mixed.length, 1);
    assert.equal(mixed[0].tokenQuality, 'mixed');
    assert.equal(mixed[0].freshInputTokens, 42000);
    assert.equal(mixed[0].outputTokens, 100); // ceil(400 / 4)

    // Tier 3: no context meter and no bubble tokens => estimated
    const est = evaluateCursorConversation({
      sessionId: 'cur-2',
      projectKey: 'Project A',
      sessionTimestampMs: Date.UTC(2026, 11, 1),
      bubbles: [
        { type: 'user', text: 'x'.repeat(80) },
        { type: 'assistant', text: 'y'.repeat(120) },
      ],
    });
    assert.equal(est[0].tokenQuality, 'estimated');
    assert.equal(est[0].freshInputTokens, 20);
    assert.equal(est[0].outputTokens, 30);
  });

  it('enforces deduplicated cross-agent active days, clean cache denominator excluding Cursor, and 30-day Claude warning', () => {
    const redactor = new ProjectRedactor();
    assert.equal(redactor.mask('secret-repo', true), 'Project A');
    assert.equal(redactor.mask('secret-repo', true), 'Project A');
    assert.equal(redactor.mask('other-repo', true), 'Project B');

    const records: SessionRecord[] = [
      {
        id: '1',
        sourceId: 's',
        agent: 'claude-code',
        model: 'claude-sonnet-4.6',
        timestamp: '2026-12-08T10:00:00Z',
        inputTokens: 100_000, // 80k cached, 20k fresh -> 80% cache hit
        outputTokens: 10_000,
        cachedTokens: 80_000,
        reasoningTokens: 0,
        sessions: 1,
        toolCalls: 10,
        project: 'alpha',
      },
      {
        id: '2',
        sourceId: 's',
        agent: 'cursor',
        model: 'claude-sonnet-4.6',
        timestamp: '2026-12-08T15:00:00Z', // SAME Tuesday as Claude Code!
        inputTokens: 900_000, // Huge uncached Cursor input should NOT dilute cacheHitRate!
        outputTokens: 50_000,
        cachedTokens: 0,
        reasoningTokens: 0,
        sessions: 1,
        toolCalls: 8,
        project: 'alpha',
      },
    ];

    const report = buildIntegrityReport(records, 1);
    assert.equal(report.deduplicatedActiveDays, 1); // Same calendar day = 1 active day
    assert.equal(Math.round(report.cleanCacheHitRatePct), 80); // Cursor excluded from denominator!
    const claudeCov = report.coverageReceipt.find((c) => c.agent === 'claude-code');
    assert.ok(claudeCov?.retentionWarning?.includes('30 days'));
    assert.ok(claudeCov?.recommendation?.includes('cleanupPeriodDays'));
  });

  it('deduplicates Claude Code chunks by message.id + requestId, keeps final streamed output, and avoids double-billing cache creation', () => {
    const lines = [
      JSON.stringify({
        timestamp: '2026-12-02T10:00:00Z',
        requestId: 'req_1',
        message: {
          id: 'msg_stream_1',
          model: 'claude-sonnet-4-6',
          usage: {
            input_tokens: 1000,
            output_tokens: 20,
            cache_read_input_tokens: 8000,
            cache_creation_input_tokens: 1000,
          },
        },
      }),
      JSON.stringify({
        timestamp: '2026-12-02T10:00:03Z',
        requestId: 'req_1',
        message: {
          id: 'msg_stream_1',
          model: 'claude-sonnet-4-6',
          usage: {
            input_tokens: 1000,
            output_tokens: 450,
            cache_read_input_tokens: 8000,
            cache_creation_input_tokens: 1000,
          },
        },
      }),
    ];

    const events = parseClaudeCodeJsonlLines(lines, {
      sessionId: 'sess-stream',
      projectKey: 'Project A',
      fallbackTimestampMs: Date.UTC(2026, 11, 2),
    });

    assert.equal(events.length, 1);
    assert.equal(events[0].outputTokens, 450);

    // Total input = fresh(1000) + cacheRead(8000) + cacheCreate(1000) = 10000 -> cache hit = 80%
    const report = buildIntegrityReport(
      [
        {
          id: 'rec-1',
          sourceId: 's',
          agent: 'claude-code',
          model: 'claude-sonnet-4-6',
          timestamp: '2026-12-02T10:00:03Z',
          inputTokens: 10_000,
          outputTokens: 450,
          cachedTokens: 8_000,
          cacheCreationTokens: 1_000,
          reasoningTokens: 0,
          sessions: 1,
          toolCalls: 1,
          project: 'Project A',
        },
      ],
      1
    );
    assert.equal(Math.round(report.cleanCacheHitRatePct), 80);
  });
});
