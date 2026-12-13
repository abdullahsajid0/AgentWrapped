export type AgentId =
  | 'antigravity'
  | 'codex'
  | 'claude-code'
  | 'opencode'
  | 'gemini-cli'
  | 'cursor'
  | 'windsurf'
  | 'aider'
  | 'custom';

export interface AgentMeta {
  readonly id: AgentId;
  readonly label: string;
  readonly shortCode: string;
  readonly vendor: string;
  readonly defaultLogPath: string;
  readonly accentHex: string;
  readonly stampInkHex: string;
}

export const AGENT_CATALOG: Record<AgentId, AgentMeta> = {
  antigravity: {
    id: 'antigravity',
    label: 'Antigravity',
    shortCode: 'AGV',
    vendor: 'Google',
    defaultLogPath: '~/.gemini/antigravity/',
    accentHex: '#1B365D',
    stampInkHex: '#1E3A8A',
  },
  codex: {
    id: 'codex',
    label: 'Codex CLI',
    shortCode: 'CDX',
    vendor: 'OpenAI',
    defaultLogPath: '~/.codex/sessions/',
    accentHex: '#14532D',
    stampInkHex: '#14532D',
  },
  'claude-code': {
    id: 'claude-code',
    label: 'Claude Code',
    shortCode: 'CLC',
    vendor: 'Anthropic',
    defaultLogPath: '~/.claude/projects/',
    accentHex: '#9A3412',
    stampInkHex: '#9A3412',
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode',
    shortCode: 'OPC',
    vendor: 'Open Source',
    defaultLogPath: '~/.local/share/opencode/',
    accentHex: '#4C1D95',
    stampInkHex: '#4C1D95',
  },
  'gemini-cli': {
    id: 'gemini-cli',
    label: 'Gemini CLI',
    shortCode: 'GEM',
    vendor: 'Google',
    defaultLogPath: '~/.gemini/tmp/',
    accentHex: '#2563EB',
    stampInkHex: '#1D4ED8',
  },
  cursor: {
    id: 'cursor',
    label: 'Cursor Agent',
    shortCode: 'CSR',
    vendor: 'Anysphere',
    defaultLogPath: '~/Library/Application Support/Cursor/',
    accentHex: '#334155',
    stampInkHex: '#334155',
  },
  windsurf: {
    id: 'windsurf',
    label: 'Windsurf Cascade',
    shortCode: 'WND',
    vendor: 'Codeium',
    defaultLogPath: '~/.codeium/windsurf/',
    accentHex: '#0F766E',
    stampInkHex: '#0F766E',
  },
  aider: {
    id: 'aider',
    label: 'Aider',
    shortCode: 'ADR',
    vendor: 'Open Source',
    defaultLogPath: '**/.aider.chat.history.md',
    accentHex: '#78350F',
    stampInkHex: '#78350F',
  },
  custom: {
    id: 'custom',
    label: 'Local Agent',
    shortCode: 'LOC',
    vendor: 'Self-Hosted',
    defaultLogPath: './agent-logs/',
    accentHex: '#57534E',
    stampInkHex: '#44403C',
  },
};

export const ALL_AGENT_IDS: AgentId[] = [
  'antigravity',
  'codex',
  'claude-code',
  'opencode',
  'gemini-cli',
  'cursor',
  'windsurf',
  'aider',
  'custom',
];

export type PassportThemeId = 'navy' | 'obsidian' | 'forest' | 'burgundy';

export interface PassportTheme {
  readonly id: PassportThemeId;
  readonly label: string;
  readonly coverBg: string;
  readonly coverAccent: string;
  readonly foilText: string;
  readonly borderHex: string;
}

export const PASSPORT_THEMES: Record<PassportThemeId, PassportTheme> = {
  navy: {
    id: 'navy',
    label: 'Diplomatic Navy',
    coverBg: '#122238',
    coverAccent: '#1B365D',
    foilText: '#D6B87A',
    borderHex: '#2A4365',
  },
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian Archive',
    coverBg: '#171717',
    coverAccent: '#262626',
    foilText: '#D4B982',
    borderHex: '#3F3F46',
  },
  forest: {
    id: 'forest',
    label: 'Forest Linen',
    coverBg: '#132A1E',
    coverAccent: '#1E402E',
    foilText: '#D8C08B',
    borderHex: '#2C533E',
  },
  burgundy: {
    id: 'burgundy',
    label: 'Archival Claret',
    coverBg: '#3A151D',
    coverAccent: '#521E29',
    foilText: '#DFC592',
    borderHex: '#6E2B39',
  },
};

export interface SessionRecord {
  readonly id: string;
  readonly sourceId: string;
  readonly agent: AgentId;
  readonly model: string;
  readonly timestamp: string; // ISO-8601
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number; // cache read tokens
  readonly cacheCreationTokens?: number; // cache write tokens (ccusage style)
  readonly reasoningTokens: number;
  readonly sessions: number;
  readonly toolCalls: number;
  readonly project: string;
  readonly estimatedCostUsd?: number; // exact reported cost from ccusage when available
}

export interface BillingBlockSummary {
  readonly id: string;
  readonly windowStart: string; // ISO-8601
  readonly windowEnd: string; // ISO-8601
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly cacheCreationTokens: number;
  readonly costUsd: number;
  readonly burnRateTokensPerMin: number;
  readonly entries: number;
  readonly primaryAgent: AgentId;
  readonly models: readonly string[];
}

export interface ImportSource {
  readonly id: string;
  readonly name: string;
  readonly format: string;
  readonly importedAt: string;
  readonly recordCount: number;
  readonly enabled: boolean;
  readonly kind: 'demo' | 'file' | 'paste' | 'manual';
}

export interface HolderProfile {
  readonly fullName: string;
  readonly handle: string;
  readonly homeCity: string;
  readonly countryCode: string; // 3-letter ISO code for MRZ
  readonly primaryStack: string;
  readonly callsign: string;
  readonly theme: PassportThemeId;
  readonly customAvatarDataUrl?: string;
}

export interface AgentSummary {
  readonly agent: AgentId;
  readonly label: string;
  readonly shortCode: string;
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly cacheCreationTokens: number;
  readonly reasoningTokens: number;
  readonly sessions: number;
  readonly toolCalls: number;
  readonly costUsd: number;
  readonly sharePct: number;
  readonly cacheRatePct: number;
  readonly topModel: string;
}

export interface ModelSummary {
  readonly model: string;
  readonly primaryAgent: AgentId;
  readonly totalTokens: number;
  readonly costUsd: number;
  readonly sharePct: number;
  readonly sessions: number;
}

export interface ProjectSummary {
  readonly project: string;
  readonly totalTokens: number;
  readonly sessions: number;
  readonly toolCalls: number;
  readonly costUsd: number;
  readonly primaryAgent: AgentId;
}

export interface MonthlyBucket {
  readonly monthIndex: number; // 0-11
  readonly label: string; // Jan..Dec
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly cacheCreationTokens: number;
  readonly costUsd: number;
  readonly sessions: number;
}

export interface HourlyBucket {
  readonly hour: number; // 0-23
  readonly totalTokens: number;
  readonly sessions: number;
}

export interface DailyActivity {
  readonly date: string; // YYYY-MM-DD
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly cacheCreationTokens: number;
  readonly costUsd: number;
  readonly sessions: number;
  readonly models: readonly string[];
  readonly level: 0 | 1 | 2 | 3 | 4;
}

export interface VisaStamp {
  readonly id: string;
  readonly title: string;
  readonly portCode: string;
  readonly subtitle: string;
  readonly earned: boolean;
  readonly earnedDate: string;
  readonly criteria: string;
  readonly evidenceValue: string;
  readonly inkHex: string;
  readonly shape: 'circle' | 'rectangle' | 'octagon' | 'shield';
  readonly rotationDeg: number;
}

export interface BuilderArchetype {
  readonly id: string;
  readonly title: string;
  readonly classification: string;
  readonly summary: string;
  readonly traits: readonly string[];
}

export interface AggregatedStats {
  readonly recordCount: number;
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly cacheCreationTokens: number;
  readonly reasoningTokens: number;
  readonly totalSessions: number;
  readonly totalToolCalls: number;
  readonly cacheHitRatePct: number;
  readonly estimatedValueUsd: number;
  readonly estimatedCacheSavingsUsd: number;
  readonly equivalentNovels: number;
  readonly activeDays: number;
  readonly longestStreakDays: number;
  readonly busiestDay: { date: string; tokens: number } | null;
  readonly busiestMonth: { label: string; tokens: number } | null;
  readonly peakHour: number;
  readonly peakHourLabel: string;
  readonly agents: readonly AgentSummary[];
  readonly models: readonly ModelSummary[];
  readonly projects: readonly ProjectSummary[];
  readonly monthly: readonly MonthlyBucket[];
  readonly hourly: readonly HourlyBucket[];
  readonly dailyMap: Record<string, DailyActivity>;
  readonly blocks: readonly BillingBlockSummary[];
  readonly peakBlock: BillingBlockSummary | null;
  readonly stamps: readonly VisaStamp[];
  readonly earnedStampCount: number;
  readonly archetype: BuilderArchetype;
  readonly passportNumber: string;
}

export const GENERATED_ASSETS = {
  passportCoverCrest: '/src/assets/images/passport_emblem_crest_1797149945198.jpg',
  archivalPaperGrain: '/src/assets/images/archival_paper_grain_1797149947673.jpg',
  defaultPortrait: '/src/assets/images/builder_portrait_avatar_1797149949100.jpg',
} as const;
