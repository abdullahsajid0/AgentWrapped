import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateSessionRecords, computeLongestStreak } from './aggregator';
import { DEFAULT_HOLDER_PROFILE } from '../../log_ingestion/data/demoDatasets';
import { buildMrzLines } from '../../../core/utils/formatters';
import type { SessionRecord } from '../../../core/models/domain';

test('computeLongestStreak finds longest consecutive UTC day sequence', () => {
  assert.equal(computeLongestStreak([]), 0);
  assert.equal(computeLongestStreak(['2026-01-01']), 1);
  assert.equal(
    computeLongestStreak([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03',
      '2026-03-06',
      '2026-03-07',
    ]),
    3
  );
});

test('aggregateSessionRecords sums tokens, cache ratio, and unlocks stamps deterministically', () => {
  const records: SessionRecord[] = [
    {
      id: '1',
      sourceId: 's1',
      agent: 'antigravity',
      model: 'gemini-3.1-pro',
      timestamp: '2026-10-01T22:00:00.000Z',
      inputTokens: 6_000_000,
      outputTokens: 1_000_000,
      cachedTokens: 4_000_000,
      reasoningTokens: 3_000_000,
      sessions: 4,
      toolCalls: 600,
      project: 'alpha',
    },
    {
      id: '2',
      sourceId: 's1',
      agent: 'codex',
      model: 'gpt-5.3-codex',
      timestamp: '2026-10-02T22:30:00.000Z',
      inputTokens: 4_000_000,
      outputTokens: 500_000,
      cachedTokens: 2_000_000,
      reasoningTokens: 2_500_000,
      sessions: 3,
      toolCalls: 500,
      project: 'beta',
    },
    {
      id: '3',
      sourceId: 's1',
      agent: 'claude-code',
      model: 'claude-opus-4.6',
      timestamp: '2026-10-03T10:00:00.000Z',
      inputTokens: 2_000_000,
      outputTokens: 400_000,
      cachedTokens: 1_200_000,
      reasoningTokens: 100_000,
      sessions: 2,
      toolCalls: 120,
      project: 'gamma',
    },
  ];

  const stats = aggregateSessionRecords(records, DEFAULT_HOLDER_PROFILE);

  assert.equal(stats.inputTokens, 12_000_000);
  assert.equal(stats.outputTokens, 1_900_000);
  assert.equal(stats.reasoningTokens, 5_600_000);
  assert.equal(stats.totalTokens, 19_500_000);
  assert.equal(stats.cachedTokens, 7_200_000);
  assert.equal(stats.cacheHitRatePct, 60);
  assert.equal(stats.longestStreakDays, 3);
  assert.equal(stats.agents[0].agent, 'antigravity');
  assert.equal(stats.peakHour, 22);

  // Verify stamps unlocked
  const earnedIds = new Set(stats.stamps.filter((s) => s.earned).map((s) => s.id));
  assert.equal(earnedIds.has('token-meridian'), true);
  assert.equal(earnedIds.has('cache-grandmaster'), true);
  assert.equal(earnedIds.has('polyglot-fleet'), true);
  assert.equal(earnedIds.has('autonomous-toolsmith'), true);
  assert.equal(earnedIds.has('deep-reasoner'), true);
});

test('handles empty records gracefully without NaN or crashes', () => {
  const stats = aggregateSessionRecords([], DEFAULT_HOLDER_PROFILE);
  assert.equal(stats.totalTokens, 0);
  assert.equal(stats.cacheHitRatePct, 0);
  assert.equal(stats.longestStreakDays, 0);
  assert.equal(stats.agents.length, 0);
  assert.equal(stats.archetype.id, 'unissued');
});

test('MRZ lines always conform to standard 44-character passport width', () => {
  const sampleProfile = {
    ...DEFAULT_HOLDER_PROFILE,
    fullName: 'Ada Lovelace',
    countryCode: 'GBR',
  };
  const [line1, line2] = buildMrzLines(sampleProfile, 'AG26-412-9081', 'AGV');
  assert.equal(line1.length, 44);
  assert.equal(line2.length, 44);
  assert.ok(line1.startsWith('P<GBRLOVELACE<<ADA'));
});

test('groups sessions into 5-hour billing blocks and preserves exact ccusage reported cost', () => {
  const records: SessionRecord[] = [
    {
      id: 'b1',
      sourceId: 'cc',
      agent: 'claude-code',
      model: 'claude-opus-4.6',
      timestamp: '2026-12-05T10:00:00.000Z',
      inputTokens: 500_000,
      outputTokens: 60_000,
      cachedTokens: 350_000,
      cacheCreationTokens: 50_000,
      reasoningTokens: 0,
      sessions: 2,
      toolCalls: 14,
      project: 'core',
      estimatedCostUsd: 3.1,
    },
    {
      id: 'b2',
      sourceId: 'cc',
      agent: 'claude-code',
      model: 'claude-opus-4.6',
      timestamp: '2026-12-05T12:30:00.000Z', // same 5-hour block
      inputTokens: 400_000,
      outputTokens: 40_000,
      cachedTokens: 250_000,
      cacheCreationTokens: 30_000,
      reasoningTokens: 0,
      sessions: 1,
      toolCalls: 9,
      project: 'core',
      estimatedCostUsd: 2.4,
    },
    {
      id: 'b3',
      sourceId: 'cc',
      agent: 'codex',
      model: 'gpt-5.3-codex',
      timestamp: '2026-12-05T18:00:00.000Z', // next 5-hour block
      inputTokens: 200_000,
      outputTokens: 20_000,
      cachedTokens: 100_000,
      cacheCreationTokens: 0,
      reasoningTokens: 0,
      sessions: 1,
      toolCalls: 5,
      project: 'cli',
      estimatedCostUsd: 1.0,
    },
  ];

  const stats = aggregateSessionRecords(records, DEFAULT_HOLDER_PROFILE);
  assert.equal(stats.blocks.length, 2);
  assert.equal(stats.cacheCreationTokens, 80_000);
  assert.equal(Number(stats.estimatedValueUsd.toFixed(2)), 6.5);
  assert.ok(stats.peakBlock);
  assert.equal(stats.peakBlock.totalTokens, 1_000_000);
  assert.equal(Number(stats.peakBlock.costUsd.toFixed(2)), 5.5);
});
