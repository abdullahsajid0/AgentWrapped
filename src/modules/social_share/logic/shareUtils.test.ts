import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTailoredCliCommand, buildSocialCaption } from './shareUtils';
import { createDemoBundle, DEFAULT_HOLDER_PROFILE } from '../../log_ingestion/data/demoDatasets';
import { aggregateSessionRecords } from '../../analytics_engine/logic/aggregator';

test('buildTailoredCliCommand outputs clean default npx -y github:abdullahsajid0/AgentWrapped when all agents are selected', () => {
  const cmd = buildTailoredCliCommand({
    source: 'npx',
    selectedAgents: ['antigravity', 'claude-code', 'codex', 'gemini-cli', 'cursor', 'windsurf', 'opencode'],
    allAgentCount: 7,
  });
  assert.equal(cmd, 'npx -y github:abdullahsajid0/AgentWrapped');
});

test('buildTailoredCliCommand includes tailored --agents, --no-cost, and --out flags for specific stacks', () => {
  const cmd = buildTailoredCliCommand({
    source: 'npx',
    selectedAgents: ['claude-code', 'codex'],
    allAgentCount: 7,
    hideCosts: true,
    jsonOnly: true,
  });
  assert.equal(cmd, 'npx -y github:abdullahsajid0/AgentWrapped --agents claude-code,codex --no-cost --out my-2026-wrapped.json');

  const ghCmd = buildTailoredCliCommand({
    source: 'github',
    selectedAgents: ['antigravity', 'cursor'],
    allAgentCount: 7,
  });
  assert.equal(ghCmd, 'npx -y github:abdullahsajid0/AgentWrapped --agents antigravity,cursor');
});

test('buildSocialCaption generates tailored copy for TikTok, LinkedIn, and X without fake persona names', () => {
  const bundle = createDemoBundle('multi-agent');
  const stats = aggregateSessionRecords(bundle.records, DEFAULT_HOLDER_PROFILE);

  const tiktok = buildSocialCaption({
    format: 'tiktok',
    stats,
    activeDays: 246,
    cacheHitRatePct: 68.4,
    archetypeTitle: 'The Polyglot Nomad',
  });
  assert.ok(tiktok.includes('npx -y github:abdullahsajid0/AgentWrapped'));
  assert.ok(tiktok.includes('#AgentWrapped'));
  assert.equal(tiktok.includes('Aarav'), false);

  const linkedin = buildSocialCaption({
    format: 'linkedin',
    stats,
    activeDays: 246,
    cacheHitRatePct: 68.4,
    archetypeTitle: 'The Polyglot Nomad',
  });
  assert.ok(linkedin.includes('Prompt cache hit rate'));
  assert.ok(linkedin.includes('github.com/abdullahsajid0/AgentWrapped'));

  const xPost = buildSocialCaption({
    format: 'x',
    stats,
    activeDays: 246,
    cacheHitRatePct: 68.4,
    archetypeTitle: 'The Polyglot Nomad',
  });
  assert.ok(xPost.length <= 280);
});
