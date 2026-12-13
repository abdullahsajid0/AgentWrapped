import type { VisaStamp } from '../../../core/models/domain';
import { formatCompactTokens, formatExactNumber, formatHourLabel } from '../../../core/utils/formatters';

export interface StampEvaluationInput {
  totalTokens: number;
  cacheHitRatePct: number;
  cachedTokens: number;
  distinctAgents: number;
  longestStreakDays: number;
  totalToolCalls: number;
  reasoningTokens: number;
  distinctProjects: number;
  peakHour: number;
  lastActiveDate: string;
}

export function evaluateVisaStamps(input: StampEvaluationInput): VisaStamp[] {
  const tokenTier =
    input.totalTokens >= 250_000_000
      ? { title: '250M Meridian', port: 'TOK-250M', threshold: '≥ 250M total tokens' }
      : input.totalTokens >= 100_000_000
        ? { title: '100M Token Club', port: 'TOK-100M', threshold: '≥ 100M total tokens' }
        : { title: '10M Token Entry', port: 'TOK-10M', threshold: '≥ 10M total tokens' };

  const isNightOwl = input.peakHour >= 21 || input.peakHour <= 3;

  return [
    {
      id: 'token-meridian',
      title: tokenTier.title,
      portCode: tokenTier.port,
      subtitle: 'Volume Clearance',
      earned: input.totalTokens >= 10_000_000,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: tokenTier.threshold,
      evidenceValue: `${formatCompactTokens(input.totalTokens)} processed`,
      inkHex: '#1B365D',
      shape: 'circle',
      rotationDeg: -4,
    },
    {
      id: 'cache-grandmaster',
      title: 'Cache Grandmaster',
      portCode: 'CCH-50',
      subtitle: 'Context Efficiency',
      earned: input.cacheHitRatePct >= 50,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Maintain ≥ 50% prompt cache reuse',
      evidenceValue: `${input.cacheHitRatePct.toFixed(1)}% hit rate (${formatCompactTokens(input.cachedTokens)})`,
      inkHex: '#14532D',
      shape: 'rectangle',
      rotationDeg: 2,
    },
    {
      id: 'polyglot-fleet',
      title: 'Polyglot Fleet',
      portCode: 'FLT-03',
      subtitle: 'Multi-Agent Transit',
      earned: input.distinctAgents >= 3,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Ship across 3 or more distinct coding agents',
      evidenceValue: `${input.distinctAgents} agents stamped`,
      inkHex: '#9A3412',
      shape: 'octagon',
      rotationDeg: -2,
    },
    {
      id: 'streak-marathon',
      title: 'Streak Marathon',
      portCode: 'STR-14',
      subtitle: 'Continuous Cadence',
      earned: input.longestStreakDays >= 14,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Sustain a 14+ consecutive day agent streak',
      evidenceValue: `${input.longestStreakDays} consecutive days`,
      inkHex: '#78350F',
      shape: 'shield',
      rotationDeg: 3,
    },
    {
      id: 'autonomous-toolsmith',
      title: 'Toolsmith Visa',
      portCode: 'TLS-1K',
      subtitle: 'Agentic Execution',
      earned: input.totalToolCalls >= 1000,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Execute 1,000+ autonomous tool invocations',
      evidenceValue: `${formatExactNumber(input.totalToolCalls)} tool calls`,
      inkHex: '#1E3A8A',
      shape: 'rectangle',
      rotationDeg: -3,
    },
    {
      id: 'deep-reasoner',
      title: 'Deep Reasoner',
      portCode: 'RSN-5M',
      subtitle: 'Chain of Thought',
      earned: input.reasoningTokens >= 5_000_000,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Log ≥ 5M thinking & reasoning tokens',
      evidenceValue: `${formatCompactTokens(input.reasoningTokens)} reasoning tokens`,
      inkHex: '#4C1D95',
      shape: 'circle',
      rotationDeg: 4,
    },
    {
      id: 'rhythm-visa',
      title: isNightOwl ? 'Night Owl Republic' : 'Daylight Dispatch',
      portCode: isNightOwl ? 'OWL-22' : 'DAY-10',
      subtitle: 'Temporal Signature',
      earned: input.totalTokens > 0,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: isNightOwl
        ? 'Peak shipping window between 9 PM and 3 AM'
        : 'Peak shipping window during daytime hours',
      evidenceValue: `Peak hour ${formatHourLabel(input.peakHour)}`,
      inkHex: '#334155',
      shape: 'octagon',
      rotationDeg: -1,
    },
    {
      id: 'multi-repo-voyager',
      title: 'Repo Voyager',
      portCode: 'WRK-04',
      subtitle: 'Workspace Stamp',
      earned: input.distinctProjects >= 4,
      earnedDate: input.lastActiveDate || 'DEC 2026',
      criteria: 'Build across 4+ distinct repositories or workspaces',
      evidenceValue: `${input.distinctProjects} workspaces logged`,
      inkHex: '#0F766E',
      shape: 'shield',
      rotationDeg: 2,
    },
  ];
}
