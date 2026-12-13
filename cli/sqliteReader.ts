import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  decodeAntigravityModelMap,
  decodeAntigravityStepMetadata,
  evaluateCursorConversation,
  type CanonicalUsageEvent,
  type CursorBubbleInput,
} from '../src/core/telemetry/normalizer.ts';

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  get(...params: unknown[]): Record<string, unknown> | undefined;
}

interface SqliteDb {
  prepare(sql: string): SqliteStatement;
  close(): void;
}

/**
 * Zero-native-build read-only SQLite opener using Node 22.5+ built-in `node:sqlite`.
 * Falls back to `immutable=1` URI when a live editor (e.g. Cursor) holds a WAL lock.
 */
export async function openReadOnlyDb(filePath: string): Promise<SqliteDb | null> {
  try {
    const sqlite = (await import('node:sqlite')) as unknown as {
      DatabaseSync: new (location: string, options?: { readOnly?: boolean }) => SqliteDb;
    };
    try {
      return new sqlite.DatabaseSync(filePath, { readOnly: true });
    } catch {
      const encoded = encodeURI(filePath.replace(/\\/g, '/'));
      return new sqlite.DatabaseSync(`file:${encoded}?immutable=1`, { readOnly: true });
    }
  } catch {
    return null;
  }
}

function hashSession(raw: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${raw}`).digest('hex').slice(0, 16);
}

/**
 * Reads a Google Antigravity SQLite `.db` conversation database strictly read-only,
 * decodes `gen_metadata.data` and `steps.metadata` Protobuf blobs, and deduplicates turns.
 */
export async function readAntigravitySqliteDb(
  dbPath: string,
  opts: { projectKey: string; sessionSalt: string }
): Promise<CanonicalUsageEvent[]> {
  const db = await openReadOnlyDb(dbPath);
  if (!db) return [];

  const events: CanonicalUsageEvent[] = [];
  const seenKeys = new Set<string>();
  const fallbackMs = fs.existsSync(dbPath) ? fs.statSync(dbPath).mtimeMs : Date.now();
  const sessionId = hashSession(path.basename(dbPath, '.db'), opts.sessionSalt);

  try {
    const modelMap = new Map<string, string>();
    try {
      const metaRows = db.prepare('SELECT data FROM gen_metadata').all();
      for (const row of metaRows) {
        if (row.data instanceof Uint8Array) {
          for (const [k, v] of decodeAntigravityModelMap(row.data)) {
            modelMap.set(k, v);
          }
        }
      }
    } catch {
      // Table may not exist in older or empty trajectories
    }

    try {
      const stepRows = db.prepare('SELECT metadata FROM steps WHERE metadata IS NOT NULL').all();
      for (const row of stepRows) {
        if (!(row.metadata instanceof Uint8Array)) continue;
        const decoded = decodeAntigravityStepMetadata(row.metadata, modelMap, {
          sessionId,
          projectKey: opts.projectKey,
          fallbackTimestampMs: fallbackMs,
        });
        if (!decoded) continue;
        if (seenKeys.has(decoded.dedupKey)) continue;
        seenKeys.add(decoded.dedupKey);
        events.push(decoded.event);
      }
    } catch {
      // Gracefully degrade if steps table schema shifted
    }
  } finally {
    db.close();
  }

  return events;
}

/**
 * Reads Cursor `state.vscdb` strictly read-only (`mode=ro`, fallback `immutable=1`)
 * and applies the 3-tier token provenance model (`exact` -> `mixed` -> `estimated`).
 */
export async function readCursorStateDb(
  dbPath: string,
  opts: { projectKey: string; sessionSalt: string }
): Promise<CanonicalUsageEvent[]> {
  const db = await openReadOnlyDb(dbPath);
  if (!db) return [];

  const events: CanonicalUsageEvent[] = [];
  const fallbackMs = fs.existsSync(dbPath) ? fs.statSync(dbPath).mtimeMs : Date.now();

  try {
    const tableCheck = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ItemTable'")
      .get();
    if (!tableCheck) return [];

    // Support both legacy `composer.composerData` and newer `composer.composerHeaders`
    const headerRow =
      db.prepare("SELECT value FROM ItemTable WHERE key = 'composer.composerHeaders'").get() ??
      db.prepare("SELECT value FROM ItemTable WHERE key = 'composer.composerData'").get();

    if (!headerRow || typeof headerRow.value !== 'string') return [];

    let parsedHeaders: Record<string, unknown>;
    try {
      parsedHeaders = JSON.parse(headerRow.value) as Record<string, unknown>;
    } catch {
      return [];
    }

    const composers = Array.isArray(parsedHeaders.allComposers)
      ? (parsedHeaders.allComposers as Array<Record<string, unknown>>)
      : [];

    const bubbleStmt = db.prepare('SELECT key, value FROM ItemTable WHERE key LIKE ?');

    for (const comp of composers.slice(0, 500)) {
      const compId = typeof comp.composerId === 'string' ? comp.composerId : '';
      if (!compId) continue;

      const createdAt = Number(comp.createdAt ?? comp.lastUpdatedAt ?? fallbackMs);
      const sessionTimestampMs = Number.isFinite(createdAt) && createdAt > 0 ? createdAt : fallbackMs;
      const breakdown =
        comp.promptTokenBreakdown && typeof comp.promptTokenBreakdown === 'object'
          ? (comp.promptTokenBreakdown as Record<string, unknown>)
          : undefined;
      const contextTokensUsed = Number(
        breakdown?.totalUsedTokens ?? comp.contextTokensUsed ?? 0
      );

      const bubbleRows = bubbleStmt.all(`bubbleId:${compId}:%`);
      const bubbles: CursorBubbleInput[] = [];
      let detectedModel: string | undefined;

      for (const bRow of bubbleRows) {
        if (typeof bRow.value !== 'string') continue;
        try {
          const b = JSON.parse(bRow.value) as Record<string, unknown>;
          const tc =
            b.tokenCount && typeof b.tokenCount === 'object'
              ? (b.tokenCount as Record<string, unknown>)
              : undefined;
          if (!detectedModel && typeof b.modelType === 'string') {
            detectedModel = b.modelType;
          }
          bubbles.push({
            inputTokens: Number(tc?.inputTokens ?? 0),
            outputTokens: Number(tc?.outputTokens ?? 0),
            text: typeof b.text === 'string' ? b.text : '',
            type: typeof b.type === 'number' || typeof b.type === 'string' ? (b.type as 'user' | 'assistant' | number) : undefined,
            model: typeof b.modelType === 'string' ? b.modelType : undefined,
            timestampMs: typeof b.createdAt === 'number' ? b.createdAt : undefined,
          });
        } catch {
          // Skip malformed bubble JSON
        }
      }

      const convEvents = evaluateCursorConversation({
        sessionId: hashSession(compId, opts.sessionSalt),
        projectKey: opts.projectKey,
        model: detectedModel,
        sessionTimestampMs,
        contextTokensUsed,
        bubbles,
      });

      events.push(...convEvents);
    }
  } finally {
    db.close();
  }

  return events;
}
