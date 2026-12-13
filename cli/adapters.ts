import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { AgentId } from '../src/core/models/domain.ts';
import {
  ProjectRedactor,
  parseClaudeCodeJsonlLines,
  parseCodexRolloutLines,
  type CanonicalUsageEvent,
} from '../src/core/telemetry/normalizer.ts';
import { readAntigravitySqliteDb, readCursorStateDb } from './sqliteReader.ts';

export interface AdapterParseOptions {
  readonly sinceMs: number;
  readonly untilMs: number;
  readonly redactProjects: boolean;
  readonly redactor: ProjectRedactor;
  readonly sessionSalt: string;
}

export interface AgentAdapter {
  readonly id: AgentId;
  readonly displayName: string;
  discoverSources(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): Promise<string[]>;
  parse(sources: string[], opts: AdapterParseOptions): AsyncGenerator<CanonicalUsageEvent>;
  getCoverageNotes(): { retentionWarning?: string; qualitySummary: string };
}

function hashId(raw: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${raw}`).digest('hex').slice(0, 16);
}

function walkFiles(dir: string, matcher: (fullPath: string) => boolean, maxFiles = 2000): string[] {
  const results: string[] = [];
  if (!dir || !fs.existsSync(dir)) return results;

  const stack = [dir];
  while (stack.length > 0 && results.length < maxFiles) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && matcher(full)) {
        results.push(full);
      }
    }
  }
  return results;
}

/**
 * Tier-1 Adapter 1: Claude Code (CLI + Desktop Agent Mode + subagents/)
 */
export const claudeCodeAdapter: AgentAdapter = {
  id: 'claude-code',
  displayName: 'Claude Code',
  async discoverSources(env, platform) {
    const home = os.homedir();
    const candidates = [
      env.CLAUDE_CONFIG_DIR ? path.join(env.CLAUDE_CONFIG_DIR, 'projects') : '',
      path.join(home, '.claude', 'projects'),
      path.join(home, '.config', 'claude', 'projects'),
      platform === 'darwin'
        ? path.join(home, 'Library', 'Application Support', 'Claude', 'local-agent-mode-sessions')
        : platform === 'win32'
          ? path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Claude', 'local-agent-mode-sessions')
          : path.join(home, '.config', 'Claude', 'local-agent-mode-sessions'),
    ].filter(Boolean);

    const files = new Set<string>();
    for (const root of candidates) {
      for (const f of walkFiles(root, (p) => p.endsWith('.jsonl'))) {
        files.add(f);
      }
    }
    return Array.from(files);
  },
  async *parse(sources, opts) {
    for (const file of sources) {
      let raw: string;
      try {
        raw = fs.readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const statMs = fs.statSync(file).mtimeMs;
      const isSubagent = file.includes(`${path.sep}subagents${path.sep}`);
      const rawProject = path.basename(path.dirname(file));
      const projectKey = opts.redactor.mask(rawProject, opts.redactProjects);
      const events = parseClaudeCodeJsonlLines(raw.split(/\r?\n/), {
        sessionId: hashId(path.basename(file, '.jsonl'), opts.sessionSalt),
        projectKey,
        fallbackTimestampMs: statMs,
        isSubagent,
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
      retentionWarning: 'CLI deletes transcripts older than 30 days by default (cleanupPeriodDays: 30).',
      qualitySummary: 'Exact token & cache counts (deduplicated by message.id)',
    };
  },
};

/**
 * Tier-1 Adapter 2: OpenAI Codex CLI (sessions/ + archived_sessions/ dedup, prefers .jsonl over .jsonl.zst)
 */
export const codexAdapter: AgentAdapter = {
  id: 'codex',
  displayName: 'OpenAI Codex CLI',
  async discoverSources(env) {
    const home = os.homedir();
    const codexHome = env.CODEX_HOME || path.join(home, '.codex');
    const activeDir = path.join(codexHome, 'sessions');
    const archivedDir = path.join(codexHome, 'archived_sessions');

    const byRelBase = new Map<string, string>();
    const addFromRoot = (root: string, isPrimary: boolean) => {
      for (const full of walkFiles(root, (p) => p.endsWith('.jsonl'))) {
        const rel = path.relative(root, full).replace(/\.jsonl$/, '');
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
      let raw: string;
      try {
        raw = fs.readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const statMs = fs.statSync(file).mtimeMs;
      const defaultProject = opts.redactor.mask('codex-session', opts.redactProjects);
      const events = parseCodexRolloutLines(raw.split(/\r?\n/), {
        sessionId: hashId(path.basename(file, '.jsonl'), opts.sessionSalt),
        projectKey: defaultProject,
        fallbackTimestampMs: statMs,
      });
      for (const ev of events) {
        if (ev.timestampMs >= opts.sinceMs && ev.timestampMs <= opts.untilMs) {
          yield {
            ...ev,
            projectKey: opts.redactor.mask(ev.projectKey, opts.redactProjects),
          };
        }
      }
    }
  },
  getCoverageNotes() {
    return {
      qualitySummary: 'Exact incremental deltas (nested cached input subtracted from fresh input)',
    };
  },
};

/**
 * Tier-1 Adapter 3: Google Antigravity IDE & CLI (SQLite .db Protobuf + graceful legacy .pb note)
 */
export const antigravityAdapter: AgentAdapter = {
  id: 'antigravity',
  displayName: 'Google Antigravity',
  async discoverSources(env) {
    const home = os.homedir();
    const roots = [
      env.ANTIGRAVITY_CONVERSATIONS_DIR || path.join(home, '.gemini', 'antigravity', 'conversations'),
      env.AGY_CONVERSATIONS_DIR || path.join(home, '.gemini', 'antigravity-cli', 'conversations'),
      path.join(home, '.t3', 'userdata', 'providers', 'antigravity'),
    ];
    const files: string[] = [];
    for (const r of roots) {
      files.push(...walkFiles(r, (p) => p.endsWith('.db')));
    }
    return files;
  },
  async *parse(sources, opts) {
    for (const dbPath of sources) {
      const projectKey = opts.redactor.mask(path.basename(path.dirname(dbPath)), opts.redactProjects);
      const events = await readAntigravitySqliteDb(dbPath, {
        projectKey,
        sessionSalt: opts.sessionSalt,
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
      retentionWarning: 'Exact on .db SQLite trajectories; older encrypted .pb logs require sidecar export.',
      qualitySummary: 'Exact on .db Protobuf wire blobs (cache & reasoning normalized)',
    };
  },
};

/**
 * Tier-1 Adapter 4: Cursor (state.vscdb read-only with WAL immutable=1 fallback + 3-tier provenance)
 */
export const cursorAdapter: AgentAdapter = {
  id: 'cursor',
  displayName: 'Cursor',
  async discoverSources(env, platform) {
    const home = os.homedir();
    const candidates = [
      platform === 'darwin'
        ? path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'state.vscdb')
        : platform === 'win32'
          ? path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Cursor', 'User', 'globalStorage', 'state.vscdb')
          : path.join(home, '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb'),
    ];
    return candidates.filter((p) => fs.existsSync(p));
  },
  async *parse(sources, opts) {
    for (const dbPath of sources) {
      const projectKey = opts.redactor.mask('cursor-workspace', opts.redactProjects);
      const events = await readCursorStateDb(dbPath, {
        projectKey,
        sessionSalt: opts.sessionSalt,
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
      retentionWarning: 'Cursor state.vscdb omits local cache metrics; uses context-meter / char estimation when bubbles log {0,0}.',
      qualitySummary: 'Mixed / Estimated provenance (excluded from Cache Hit Rate denominator)',
    };
  },
};

function createGenericJsonlAdapter(config: {
  id: AgentId;
  displayName: string;
  getRoots: (env: NodeJS.ProcessEnv, platform: NodeJS.Platform, home: string) => string[];
}): AgentAdapter {
  return {
    id: config.id,
    displayName: config.displayName,
    async discoverSources(env, platform) {
      const home = os.homedir();
      const files = new Set<string>();
      for (const root of config.getRoots(env, platform, home)) {
        for (const f of walkFiles(root, (p) => p.endsWith('.jsonl') || p.endsWith('.json'))) {
          files.add(f);
        }
      }
      return Array.from(files);
    },
    async *parse(sources, opts) {
      for (const file of sources) {
        let raw: string;
        try {
          raw = fs.readFileSync(file, 'utf8');
        } catch {
          continue;
        }
        const statMs = fs.statSync(file).mtimeMs;
        const lines = file.endsWith('.jsonl') ? raw.split(/\r?\n/) : [raw];
        const projectKey = opts.redactor.mask(path.basename(path.dirname(file)), opts.redactProjects);
        const sessionId = hashId(path.basename(file), opts.sessionSalt);
        let turnIdx = 0;

        for (const line of lines) {
          if (!line.includes('token') && !line.includes('usage')) continue;
          let obj: Record<string, unknown>;
          try {
            obj = JSON.parse(line) as Record<string, unknown>;
          } catch {
            continue;
          }
          const msg = obj.message && typeof obj.message === 'object' ? (obj.message as Record<string, unknown>) : undefined;
          const usage = (msg?.usage ?? obj.tokens ?? obj.usage) as Record<string, unknown> | undefined;
          if (!usage || typeof usage !== 'object') continue;

          const input = Math.max(0, Number(usage.input_tokens ?? usage.input ?? usage.prompt_tokens ?? 0) || 0);
          const output = Math.max(0, Number(usage.output_tokens ?? usage.output ?? usage.completion_tokens ?? 0) || 0);
          const cacheRead = Math.max(0, Number(usage.cache_read_input_tokens ?? usage.cached_input_tokens ?? usage.cached ?? 0) || 0);
          const cacheCreate = Math.max(0, Number(usage.cache_creation_input_tokens ?? usage.cacheCreationTokens ?? 0) || 0);
          const reasoning = Math.max(0, Number(usage.reasoning_output_tokens ?? usage.thoughts ?? 0) || 0);
          if (input + output + cacheRead + cacheCreate + reasoning === 0) continue;

          const ts = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : NaN;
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
            tokenQuality: config.id === 'windsurf' ? 'estimated' : 'exact',
            timestampQuality: Number.isFinite(ts) ? 'exact' : 'file',
          };
        }
      }
    },
    getCoverageNotes() {
      return {
        qualitySummary:
          config.id === 'windsurf'
            ? 'Estimated from local JSON/JSONL logs'
            : 'Exact token counts from local JSON/JSONL logs',
      };
    },
  };
}

export const geminiCliAdapter = createGenericJsonlAdapter({
  id: 'gemini-cli',
  displayName: 'Gemini CLI',
  getRoots: (_env, _platform, home) => [path.join(home, '.gemini', 'tmp')],
});

export const windsurfAdapter = createGenericJsonlAdapter({
  id: 'windsurf',
  displayName: 'Windsurf',
  getRoots: (_env, _platform, home) => [path.join(home, '.codeium', 'windsurf')],
});

export const opencodeAdapter = createGenericJsonlAdapter({
  id: 'opencode',
  displayName: 'OpenCode',
  getRoots: (_env, _platform, home) => [path.join(home, '.local', 'share', 'opencode')],
});

export const TIER_1_ADAPTERS: readonly AgentAdapter[] = [
  claudeCodeAdapter,
  codexAdapter,
  antigravityAdapter,
  cursorAdapter,
  geminiCliAdapter,
  windsurfAdapter,
  opencodeAdapter,
];

