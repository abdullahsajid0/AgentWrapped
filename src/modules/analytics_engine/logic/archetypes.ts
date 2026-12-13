import type { BuilderArchetype } from '../../../core/models/domain';

export interface ArchetypeInput {
  totalTokens: number;
  distinctAgents: number;
  cacheHitRatePct: number;
  reasoningSharePct: number;
  peakHour: number;
  totalToolCalls: number;
  longestStreakDays: number;
}

export function classifyBuilderArchetype(input: ArchetypeInput): BuilderArchetype {
  if (input.totalTokens === 0) {
    return {
      id: 'unissued',
      title: 'Awaiting First Dispatch',
      classification: 'Unstamped 2026 Passport',
      summary: 'Import your local Antigravity, Codex, Claude Code, or Gemini CLI logs to issue your 2026 passport classification.',
      traits: ['100% On-Device', 'Zero Upload', 'Ready to Stamp'],
    };
  }

  const isNocturnal = input.peakHour >= 21 || input.peakHour <= 3;
  const isEarlyRiser = input.peakHour >= 5 && input.peakHour <= 9;
  const isPolyglot = input.distinctAgents >= 3;
  const isCacheMaster = input.cacheHitRatePct >= 55;
  const isHeavyReasoner = input.reasoningSharePct >= 6;
  const isToolsmith = input.totalToolCalls >= 1500;

  if (isPolyglot && isCacheMaster) {
    return {
      id: 'orchestrator',
      title: isNocturnal ? 'Nocturnal Fleet Orchestrator' : 'Multi-Agent Fleet Orchestrator',
      classification: 'Class I · Polyglot Systems',
      summary:
        'You choreograph multiple coding agents across workspaces while keeping context cache efficiency remarkably high.',
      traits: [
        `${input.distinctAgents} Active Agents`,
        `${input.cacheHitRatePct.toFixed(1)}% Cache Reuse`,
        isNocturnal ? 'After-Hours Shipper' : 'Steady Velocity',
      ],
    };
  }

  if (isHeavyReasoner) {
    return {
      id: 'deep-architect',
      title: 'Deep-Reasoning Architect',
      classification: 'Class II · Deliberative Systems',
      summary:
        'You lean heavily on extended reasoning budgets to untangle hard architecture, refactors, and edge-case bugs.',
      traits: [
        `${input.reasoningSharePct.toFixed(1)}% Reasoning Share`,
        `${input.longestStreakDays}-Day Max Streak`,
        isToolsmith ? 'High Tool Autonomy' : 'Precision Prompts',
      ],
    };
  }

  if (isToolsmith) {
    return {
      id: 'autonomous-toolsmith',
      title: 'Autonomous Loop Builder',
      classification: 'Class III · Agentic Execution',
      summary:
        'You treat coding agents as real engineering teammates — delegating builds, tests, file edits, and verification loops end to end.',
      traits: [
        `${input.totalToolCalls.toLocaleString('en-US')} Tool Calls`,
        `${input.distinctAgents} Agent${input.distinctAgents === 1 ? '' : 's'}`,
        isEarlyRiser ? 'Morning Builder' : 'Full-Cycle Runner',
      ],
    };
  }

  return {
    id: 'craft-navigator',
    title: isNocturnal ? 'Midnight Code Navigator' : 'Focused Craft Navigator',
    classification: 'Class IV · Precision Engineering',
    summary:
      'Disciplined, deliberate sessions with tight feedback cycles and clear architectural intent across your 2026 repositories.',
    traits: [
      `${input.longestStreakDays}-Day Max Streak`,
      `${input.cacheHitRatePct.toFixed(1)}% Cache Hit`,
      `${input.distinctAgents} Active Agent${input.distinctAgents === 1 ? '' : 's'}`,
    ],
  };
}
