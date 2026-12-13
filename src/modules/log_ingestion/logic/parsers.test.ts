import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgentLogText } from './parsers';

test('parses OpenAI Codex CLI JSONL token_count events', () => {
  const sample = [
    JSON.stringify({
      type: 'event_msg',
      timestamp: '2026-10-14T22:15:00.000Z',
      model: 'gpt-5.3-codex',
      cwd: '/Users/dev/repos/ledger-core',
      payload: {
        type: 'token_count',
        info: {
          last_token_usage: {
            input_tokens: 420000,
            cached_input_tokens: 280000,
            output_tokens: 48000,
            reasoning_output_tokens: 18000,
          },
        },
      },
    }),
    JSON.stringify({ type: 'session_meta', payload: { version: '1.0' } }),
  ].join('\n');

  const res = parseAgentLogText(sample, 'src-1', 'codex-session.jsonl');
  assert.equal(res.ok, true);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].agent, 'codex');
  assert.equal(res.records[0].inputTokens, 420000);
  assert.equal(res.records[0].cachedTokens, 280000);
  assert.equal(res.records[0].reasoningTokens, 18000);
  assert.equal(res.records[0].project, 'ledger-core');
});

test('parses Claude Code JSONL message.usage entries and counts tool_use blocks', () => {
  const sample = JSON.stringify({
    timestamp: '2026-09-02T11:30:00.000Z',
    cwd: '/workspace/design-system',
    message: {
      model: 'claude-opus-4.6',
      usage: {
        input_tokens: 50000,
        cache_read_input_tokens: 300000,
        cache_creation_input_tokens: 20000,
        output_tokens: 35000,
      },
      content: [{ type: 'tool_use' }, { type: 'text' }, { type: 'tool_use' }],
    },
  });

  const res = parseAgentLogText(sample, 'src-2', 'project.jsonl');
  assert.equal(res.ok, true);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].agent, 'claude-code');
  assert.equal(res.records[0].inputTokens, 370000);
  assert.equal(res.records[0].cachedTokens, 300000);
  assert.equal(res.records[0].toolCalls, 2);
});

test('parses Antigravity JSON export with tokens block', () => {
  const sample = JSON.stringify({
    agent: 'antigravity',
    workspace: '/projects/orbit-engine',
    records: [
      {
        model: 'gemini-3.1-pro',
        timestamp: '2026-11-20T21:05:00.000Z',
        tokens: { input: 610000, output: 94000, cached: 410000, thoughts: 42000 },
        toolCalls: 19,
      },
    ],
  });

  const res = parseAgentLogText(sample, 'src-3', 'antigravity-export.json');
  assert.equal(res.ok, true);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].agent, 'antigravity');
  assert.equal(res.records[0].outputTokens, 94000);
  assert.equal(res.records[0].reasoningTokens, 42000);
  assert.equal(res.records[0].project, 'orbit-engine');
});

test('parses generic agent CSV telemetry', () => {
  const csv = [
    'date,agent,model,input_tokens,output_tokens,cached_tokens,project',
    '2026-08-12,cursor,claude-sonnet-4.5,180000,24000,90000,web-client',
    '2026-08-13,gemini-cli,gemini-3-flash,220000,31000,110000,cli-tools',
  ].join('\n');

  const res = parseAgentLogText(csv, 'src-4', 'telemetry.csv');
  assert.equal(res.ok, true);
  assert.equal(res.records.length, 2);
  assert.equal(res.records[0].agent, 'cursor');
  assert.equal(res.records[1].agent, 'gemini-cli');
});

test('rejects invalid or empty input with clear validation error', () => {
  const emptyRes = parseAgentLogText('   ', 'src-5');
  assert.equal(emptyRes.ok, false);
  assert.ok(emptyRes.error && emptyRes.error.length > 0);

  const badRes = parseAgentLogText('hello world not valid logs', 'src-6');
  assert.equal(badRes.ok, false);
  assert.ok(badRes.error && badRes.error.includes('Unsupported format'));
});

test('parses official ccusage daily --json with modelBreakdowns, cache creation/read, and exact cost', () => {
  const payload = JSON.stringify({
    daily: [
      {
        date: '2026-11-18',
        agent: 'all',
        inputTokens: 150000,
        outputTokens: 45000,
        cacheCreationTokens: 80000,
        cacheReadTokens: 900000,
        totalTokens: 1175000,
        totalCost: 4.55,
        modelsUsed: ['claude-opus-4.6', 'gpt-5.3-codex'],
        modelBreakdowns: [
          {
            modelName: 'claude-opus-4.6',
            inputTokens: 100000,
            outputTokens: 30000,
            cacheCreationTokens: 80000,
            cacheReadTokens: 600000,
            cost: 3.25,
          },
          {
            modelName: 'gpt-5.3-codex',
            inputTokens: 50000,
            outputTokens: 15000,
            cacheCreationTokens: 0,
            cacheReadTokens: 300000,
            cost: 1.3,
          },
        ],
      },
    ],
  });

  const res = parseAgentLogText(payload, 'cc-daily');
  assert.equal(res.ok, true);
  assert.equal(res.formatLabel, 'ccusage daily JSON');
  assert.equal(res.records.length, 2);
  assert.equal(res.records[0].agent, 'claude-code');
  assert.equal(res.records[0].cacheCreationTokens, 80000);
  assert.equal(res.records[0].cachedTokens, 600000);
  assert.equal(res.records[0].estimatedCostUsd, 3.25);
  assert.equal(res.records[1].agent, 'codex');
  assert.equal(res.records[1].estimatedCostUsd, 1.3);
});

test('parses ccusage blocks --json and skips gap blocks', () => {
  const payload = JSON.stringify({
    blocks: [
      {
        id: 'gap-1',
        isGap: true,
        startTime: '2026-12-01T00:00:00.000Z',
        endTime: '2026-12-01T05:00:00.000Z',
      },
      {
        id: 'blk-1',
        isGap: false,
        startTime: '2026-12-01T14:00:00.000Z',
        endTime: '2026-12-01T19:00:00.000Z',
        entries: 12,
        tokenCounts: {
          inputTokens: 90000,
          outputTokens: 32000,
          cacheCreationInputTokens: 40000,
          cacheReadInputTokens: 520000,
        },
        costUSD: 2.18,
        models: ['claude-sonnet-4.5'],
      },
    ],
  });

  const res = parseAgentLogText(payload, 'cc-blocks');
  assert.equal(res.ok, true);
  assert.equal(res.formatLabel, 'ccusage blocks JSON');
  assert.equal(res.records.length, 1);
  assert.equal(res.skippedLines, 1);
  assert.equal(res.records[0].cachedTokens, 520000);
  assert.equal(res.records[0].cacheCreationTokens, 40000);
  assert.equal(res.records[0].estimatedCostUsd, 2.18);
});

test('parses ccusage session --json with --no-cost cleanly', () => {
  const payload = JSON.stringify({
    sessions: [
      {
        sessionId: 'sess-99',
        projectPath: '/Users/dev/repos/agent-runtime',
        inputTokens: 120000,
        outputTokens: 28000,
        cacheCreationTokens: 30000,
        cacheReadTokens: 400000,
        lastActivity: '2026-12-04T20:00:00.000Z',
        modelsUsed: ['gemini-3.1-pro'],
        agent: 'opencode',
      },
    ],
  });

  const res = parseAgentLogText(payload, 'cc-sess');
  assert.equal(res.ok, true);
  assert.equal(res.formatLabel, 'ccusage session JSON');
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].agent, 'opencode');
  assert.equal(res.records[0].project, 'agent-runtime');
  assert.equal(res.records[0].estimatedCostUsd, undefined);
});
