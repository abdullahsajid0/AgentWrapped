import {
  AGENT_CATALOG,
  type AgentId,
  type AgentSummary,
  type AggregatedStats,
  type BillingBlockSummary,
  type DailyActivity,
  type HolderProfile,
  type HourlyBucket,
  type ModelSummary,
  type MonthlyBucket,
  type ProjectSummary,
  type SessionRecord,
} from '../../../core/models/domain';
import {
  estimateTokenCostUsd,
  formatHourLabel,
  formatShortDate,
  generatePassportNumber,
} from '../../../core/utils/formatters';
import { classifyBuilderArchetype } from './archetypes';
import { evaluateVisaStamps } from './stamps';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;

export function computeLongestStreak(sortedUniqueYmdDates: string[]): number {
  if (sortedUniqueYmdDates.length === 0) return 0;
  let longest = 1;
  let current = 1;

  for (let i = 1; i < sortedUniqueYmdDates.length; i++) {
    const prevMs = Date.parse(`${sortedUniqueYmdDates[i - 1]}T00:00:00Z`);
    const currMs = Date.parse(`${sortedUniqueYmdDates[i]}T00:00:00Z`);
    const diffDays = Math.round((currMs - prevMs) / 86_400_000);
    if (diffDays === 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return longest;
}

function recordCostUsd(rec: SessionRecord): { totalUsd: number; cacheSavingsUsd: number } {
  const estimated = estimateTokenCostUsd(
    rec.inputTokens,
    rec.outputTokens,
    rec.cachedTokens,
    rec.reasoningTokens
  );
  if (typeof rec.estimatedCostUsd === 'number' && Number.isFinite(rec.estimatedCostUsd)) {
    return {
      totalUsd: rec.estimatedCostUsd,
      cacheSavingsUsd: estimated.cacheSavingsUsd,
    };
  }
  return estimated;
}

export function computeFiveHourBlocks(records: readonly SessionRecord[]): BillingBlockSummary[] {
  if (records.length === 0) return [];

  const withTime = records
    .map((r) => ({ rec: r, ms: Date.parse(r.timestamp) }))
    .filter((item) => !Number.isNaN(item.ms))
    .sort((a, b) => a.ms - b.ms);

  if (withTime.length === 0) return [];

  const blocks: BillingBlockSummary[] = [];
  let currentStartMs = withTime[0].ms;
  let currentItems: Array<{ rec: SessionRecord; ms: number }> = [];

  const flush = () => {
    if (currentItems.length === 0) return;
    let totalTokens = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let cachedTokens = 0;
    let cacheCreationTokens = 0;
    let costUsd = 0;
    let entries = 0;
    const modelSet = new Set<string>();
    const agentTokens = new Map<AgentId, number>();

    for (const { rec } of currentItems) {
      const recTotal = rec.inputTokens + rec.outputTokens + rec.reasoningTokens;
      const recCost = recordCostUsd(rec).totalUsd;
      totalTokens += recTotal;
      inputTokens += rec.inputTokens;
      outputTokens += rec.outputTokens;
      cachedTokens += Math.min(rec.inputTokens, rec.cachedTokens);
      cacheCreationTokens += rec.cacheCreationTokens ?? 0;
      costUsd += recCost;
      entries += Math.max(1, rec.sessions);
      modelSet.add(rec.model);
      agentTokens.set(rec.agent, (agentTokens.get(rec.agent) ?? 0) + recTotal);
    }

    let primaryAgent: AgentId = currentItems[0].rec.agent;
    let bestTok = -1;
    for (const [ag, tok] of agentTokens.entries()) {
      if (tok > bestTok) {
        bestTok = tok;
        primaryAgent = ag;
      }
    }

    const windowEndMs = currentStartMs + FIVE_HOURS_MS;
    const spanMinutes = Math.max(30, (currentItems[currentItems.length - 1].ms - currentStartMs) / 60_000);
    const burnRateTokensPerMin = Math.round(totalTokens / Math.min(300, spanMinutes));

    blocks.push({
      id: `blk-${new Date(currentStartMs).toISOString()}`,
      windowStart: new Date(currentStartMs).toISOString(),
      windowEnd: new Date(windowEndMs).toISOString(),
      totalTokens,
      inputTokens,
      outputTokens,
      cachedTokens,
      cacheCreationTokens,
      costUsd,
      burnRateTokensPerMin,
      entries,
      primaryAgent,
      models: Array.from(modelSet),
    });
  };

  for (const item of withTime) {
    if (currentItems.length > 0 && item.ms - currentStartMs >= FIVE_HOURS_MS) {
      flush();
      currentStartMs = item.ms;
      currentItems = [item];
    } else {
      currentItems.push(item);
    }
  }
  flush();

  return blocks.sort((a, b) => b.windowStart.localeCompare(a.windowStart));
}

export function aggregateSessionRecords(
  records: readonly SessionRecord[],
  profile: HolderProfile
): AggregatedStats {
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedTokens = 0;
  let cacheCreationTokens = 0;
  let reasoningTokens = 0;
  let totalSessions = 0;
  let totalToolCalls = 0;
  let estimatedValueUsd = 0;
  let estimatedCacheSavingsUsd = 0;

  const agentAcc = new Map<
    AgentId,
    {
      input: number;
      output: number;
      cached: number;
      cacheCreation: number;
      reasoning: number;
      sessions: number;
      toolCalls: number;
      costUsd: number;
      models: Map<string, number>;
    }
  >();

  const modelAcc = new Map<string, { tokens: number; sessions: number; costUsd: number; agent: AgentId }>();
  const projectAcc = new Map<
    string,
    { tokens: number; sessions: number; toolCalls: number; costUsd: number; agent: AgentId }
  >();

  const monthlyTotals = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    label: MONTH_LABELS[idx],
    totalTokens: 0,
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    cacheCreationTokens: 0,
    costUsd: 0,
    sessions: 0,
  }));

  const hourlyTotals = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    totalTokens: 0,
    sessions: 0,
  }));

  const dailyTotals = new Map<
    string,
    {
      tokens: number;
      inputTokens: number;
      outputTokens: number;
      cachedTokens: number;
      cacheCreationTokens: number;
      costUsd: number;
      sessions: number;
      models: Set<string>;
    }
  >();

  for (const rec of records) {
    const recTotal = rec.inputTokens + rec.outputTokens + rec.reasoningTokens;
    const recCached = Math.min(rec.inputTokens, rec.cachedTokens);
    const recCacheCreate = rec.cacheCreationTokens ?? 0;
    const recCost = recordCostUsd(rec);

    inputTokens += rec.inputTokens;
    outputTokens += rec.outputTokens;
    cachedTokens += recCached;
    cacheCreationTokens += recCacheCreate;
    reasoningTokens += rec.reasoningTokens;
    totalSessions += rec.sessions;
    totalToolCalls += rec.toolCalls;
    estimatedValueUsd += recCost.totalUsd;
    estimatedCacheSavingsUsd += recCost.cacheSavingsUsd;

    // Agent bucket
    const a = agentAcc.get(rec.agent) ?? {
      input: 0,
      output: 0,
      cached: 0,
      cacheCreation: 0,
      reasoning: 0,
      sessions: 0,
      toolCalls: 0,
      costUsd: 0,
      models: new Map<string, number>(),
    };
    a.input += rec.inputTokens;
    a.output += rec.outputTokens;
    a.cached += recCached;
    a.cacheCreation += recCacheCreate;
    a.reasoning += rec.reasoningTokens;
    a.sessions += rec.sessions;
    a.toolCalls += rec.toolCalls;
    a.costUsd += recCost.totalUsd;
    a.models.set(rec.model, (a.models.get(rec.model) ?? 0) + recTotal);
    agentAcc.set(rec.agent, a);

    // Model bucket
    const m = modelAcc.get(rec.model) ?? { tokens: 0, sessions: 0, costUsd: 0, agent: rec.agent };
    m.tokens += recTotal;
    m.sessions += rec.sessions;
    m.costUsd += recCost.totalUsd;
    modelAcc.set(rec.model, m);

    // Project bucket
    const projName = rec.project || 'local-workspace';
    const p = projectAcc.get(projName) ?? {
      tokens: 0,
      sessions: 0,
      toolCalls: 0,
      costUsd: 0,
      agent: rec.agent,
    };
    p.tokens += recTotal;
    p.sessions += rec.sessions;
    p.toolCalls += rec.toolCalls;
    p.costUsd += recCost.totalUsd;
    projectAcc.set(projName, p);

    // Time buckets
    const dt = new Date(rec.timestamp);
    if (!Number.isNaN(dt.getTime())) {
      const mIdx = dt.getUTCMonth();
      if (mIdx >= 0 && mIdx < 12) {
        monthlyTotals[mIdx].totalTokens += recTotal;
        monthlyTotals[mIdx].inputTokens += rec.inputTokens;
        monthlyTotals[mIdx].outputTokens += rec.outputTokens;
        monthlyTotals[mIdx].cachedTokens += recCached;
        monthlyTotals[mIdx].cacheCreationTokens += recCacheCreate;
        monthlyTotals[mIdx].costUsd += recCost.totalUsd;
        monthlyTotals[mIdx].sessions += rec.sessions;
      }
      const hr = dt.getUTCHours();
      if (hr >= 0 && hr < 24) {
        hourlyTotals[hr].totalTokens += recTotal;
        hourlyTotals[hr].sessions += rec.sessions;
      }
      const ymd = dt.toISOString().slice(0, 10);
      const dayEntry = dailyTotals.get(ymd) ?? {
        tokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        cacheCreationTokens: 0,
        costUsd: 0,
        sessions: 0,
        models: new Set<string>(),
      };
      dayEntry.tokens += recTotal;
      dayEntry.inputTokens += rec.inputTokens;
      dayEntry.outputTokens += rec.outputTokens;
      dayEntry.cachedTokens += recCached;
      dayEntry.cacheCreationTokens += recCacheCreate;
      dayEntry.costUsd += recCost.totalUsd;
      dayEntry.sessions += rec.sessions;
      dayEntry.models.add(rec.model);
      dailyTotals.set(ymd, dayEntry);
    }
  }

  const totalTokens = inputTokens + outputTokens + reasoningTokens;
  const cacheHitRatePct = inputTokens > 0 ? (cachedTokens / inputTokens) * 100 : 0;
  const reasoningSharePct = totalTokens > 0 ? (reasoningTokens / totalTokens) * 100 : 0;
  const equivalentNovels = Math.round(totalTokens / 115_000);

  const agents: AgentSummary[] = Array.from(agentAcc.entries())
    .map(([agentId, data]) => {
      const aTotal = data.input + data.output + data.reasoning;
      let topModel = '—';
      let topModelTokens = -1;
      for (const [mName, mTok] of data.models.entries()) {
        if (mTok > topModelTokens) {
          topModel = mName;
          topModelTokens = mTok;
        }
      }
      return {
        agent: agentId,
        label: AGENT_CATALOG[agentId].label,
        shortCode: AGENT_CATALOG[agentId].shortCode,
        totalTokens: aTotal,
        inputTokens: data.input,
        outputTokens: data.output,
        cachedTokens: data.cached,
        cacheCreationTokens: data.cacheCreation,
        reasoningTokens: data.reasoning,
        sessions: data.sessions,
        toolCalls: data.toolCalls,
        costUsd: data.costUsd,
        sharePct: totalTokens > 0 ? (aTotal / totalTokens) * 100 : 0,
        cacheRatePct: data.input > 0 ? (data.cached / data.input) * 100 : 0,
        topModel,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const models: ModelSummary[] = Array.from(modelAcc.entries())
    .map(([model, data]) => ({
      model,
      primaryAgent: data.agent,
      totalTokens: data.tokens,
      costUsd: data.costUsd,
      sharePct: totalTokens > 0 ? (data.tokens / totalTokens) * 100 : 0,
      sessions: data.sessions,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const projects: ProjectSummary[] = Array.from(projectAcc.entries())
    .map(([project, data]) => ({
      project,
      totalTokens: data.tokens,
      sessions: data.sessions,
      toolCalls: data.toolCalls,
      costUsd: data.costUsd,
      primaryAgent: data.agent,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const sortedDates = Array.from(dailyTotals.keys()).sort();
  const longestStreakDays = computeLongestStreak(sortedDates);

  let maxDailyTokens = 0;
  let busiestDay: { date: string; tokens: number } | null = null;
  for (const [date, info] of dailyTotals.entries()) {
    if (info.tokens > maxDailyTokens) {
      maxDailyTokens = info.tokens;
      busiestDay = { date, tokens: info.tokens };
    }
  }

  const dailyMap: Record<string, DailyActivity> = {};
  for (const [date, info] of dailyTotals.entries()) {
    const ratio = maxDailyTokens > 0 ? info.tokens / maxDailyTokens : 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      info.tokens <= 0
        ? 0
        : ratio < 0.25
          ? 1
          : ratio < 0.52
            ? 2
            : ratio < 0.78
              ? 3
              : 4;
    dailyMap[date] = {
      date,
      totalTokens: info.tokens,
      inputTokens: info.inputTokens,
      outputTokens: info.outputTokens,
      cachedTokens: info.cachedTokens,
      cacheCreationTokens: info.cacheCreationTokens,
      costUsd: info.costUsd,
      sessions: info.sessions,
      models: Array.from(info.models),
      level,
    };
  }

  let busiestMonth: { label: string; tokens: number } | null = null;
  for (const mb of monthlyTotals) {
    if (mb.totalTokens > (busiestMonth?.tokens ?? 0)) {
      busiestMonth = { label: mb.label, tokens: mb.totalTokens };
    }
  }

  let peakHour = 21;
  let peakHourTokens = -1;
  for (const hb of hourlyTotals) {
    if (hb.totalTokens > peakHourTokens) {
      peakHourTokens = hb.totalTokens;
      peakHour = hb.hour;
    }
  }

  const blocks = computeFiveHourBlocks(records);
  const peakBlock =
    blocks.length > 0
      ? blocks.reduce((best, curr) => (curr.totalTokens > best.totalTokens ? curr : best), blocks[0])
      : null;

  const lastActiveDate =
    sortedDates.length > 0 ? formatShortDate(sortedDates[sortedDates.length - 1]) : 'DEC 2026';

  const stamps = evaluateVisaStamps({
    totalTokens,
    cacheHitRatePct,
    cachedTokens,
    distinctAgents: agents.length,
    longestStreakDays,
    totalToolCalls,
    reasoningTokens,
    distinctProjects: projects.length,
    peakHour,
    lastActiveDate,
  });

  const archetype = classifyBuilderArchetype({
    totalTokens,
    distinctAgents: agents.length,
    cacheHitRatePct,
    reasoningSharePct,
    peakHour,
    totalToolCalls,
    longestStreakDays,
  });

  const passportNumber = generatePassportNumber(totalTokens, records.length, profile.handle);

  return {
    recordCount: records.length,
    totalTokens,
    inputTokens,
    outputTokens,
    cachedTokens,
    cacheCreationTokens,
    reasoningTokens,
    totalSessions,
    totalToolCalls,
    cacheHitRatePct,
    estimatedValueUsd,
    estimatedCacheSavingsUsd,
    equivalentNovels,
    activeDays: sortedDates.length,
    longestStreakDays,
    busiestDay,
    busiestMonth,
    peakHour,
    peakHourLabel: formatHourLabel(peakHour),
    agents,
    models,
    projects,
    monthly: monthlyTotals as MonthlyBucket[],
    hourly: hourlyTotals as HourlyBucket[],
    dailyMap,
    blocks,
    peakBlock,
    stamps,
    earnedStampCount: stamps.filter((s) => s.earned).length,
    archetype,
    passportNumber,
  };
}
