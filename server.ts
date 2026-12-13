import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'wraps.json');

export interface PublishedWrapPayload {
  readonly v: 1;
  readonly year: number;
  readonly handle: string;
  readonly fullName: string;
  readonly archetypeTitle: string;
  readonly archetypeReason: string;
  readonly totalTokens: number;
  readonly totalSessions: number;
  readonly activeDays: number;
  readonly longestStreakDays: number;
  readonly cacheHitRatePct: number;
  readonly peakHour: number;
  readonly hideCosts: boolean;
  readonly apiEquivalentUsd?: number;
  readonly cacheSavingsUsd?: number;
  readonly topAgents: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly sharePct: number;
    readonly tokens: number;
  }>;
  readonly topModels: ReadonlyArray<{
    readonly name: string;
    readonly tokens: number;
  }>;
  readonly topTools: ReadonlyArray<{
    readonly name: string;
    readonly count: number;
  }>;
  readonly coverage: ReadonlyArray<{
    readonly agent: string;
    readonly days: number;
    readonly quality: 'exact' | 'mixed' | 'estimated';
  }>;
}

interface StoredWrapRecord {
  readonly slug: string;
  readonly createdAt: string;
  readonly deleteTokenHash: string;
  readonly payload: PublishedWrapPayload;
}

const SLUG_RE = /^[a-z0-9]{6,12}$/;

function sanitizeText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  // Strip HTML/SVG metacharacters and control chars as defense-in-depth
  const cleaned = raw
    .replace(/[<>&"'\\\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function clampNum(raw: unknown, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function generateSlug(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(7);
  let out = '';
  for (let i = 0; i < 7; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function validateAndSanitizePayload(body: unknown): PublishedWrapPayload | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;

  const topAgentsRaw = Array.isArray(b.topAgents) ? b.topAgents.slice(0, 6) : [];
  const topModelsRaw = Array.isArray(b.topModels) ? b.topModels.slice(0, 5) : [];
  const topToolsRaw = Array.isArray(b.topTools) ? b.topTools.slice(0, 6) : [];
  const coverageRaw = Array.isArray(b.coverage) ? b.coverage.slice(0, 8) : [];

  const hideCosts = Boolean(b.hideCosts);

  return {
    v: 1,
    year: Math.round(clampNum(b.year ?? 2026, 2024, 2030)),
    handle: sanitizeText(b.handle, 32, 'builder'),
    fullName: sanitizeText(b.fullName, 48, '2026 Builder'),
    archetypeTitle: sanitizeText(b.archetypeTitle, 48, 'The Polyglot Nomad'),
    archetypeReason: sanitizeText(b.archetypeReason, 120, 'Multi-agent engineering flow'),
    totalTokens: Math.round(clampNum(b.totalTokens, 0, 100_000_000_000)),
    totalSessions: Math.round(clampNum(b.totalSessions, 0, 1_000_000)),
    activeDays: Math.round(clampNum(b.activeDays, 0, 366)),
    longestStreakDays: Math.round(clampNum(b.longestStreakDays, 0, 366)),
    cacheHitRatePct: Number(clampNum(b.cacheHitRatePct, 0, 100).toFixed(1)),
    peakHour: Math.round(clampNum(b.peakHour, 0, 23)),
    hideCosts,
    apiEquivalentUsd: hideCosts ? undefined : Number(clampNum(b.apiEquivalentUsd, 0, 1_000_000).toFixed(2)),
    cacheSavingsUsd: hideCosts ? undefined : Number(clampNum(b.cacheSavingsUsd, 0, 1_000_000).toFixed(2)),
    topAgents: topAgentsRaw.map((item) => {
      const a = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: sanitizeText(a.id, 24, 'custom'),
        label: sanitizeText(a.label, 32, 'Agent'),
        sharePct: Number(clampNum(a.sharePct, 0, 100).toFixed(1)),
        tokens: Math.round(clampNum(a.tokens, 0, 100_000_000_000)),
      };
    }),
    topModels: topModelsRaw.map((item) => {
      const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        name: sanitizeText(m.name, 40, 'Model'),
        tokens: Math.round(clampNum(m.tokens, 0, 100_000_000_000)),
      };
    }),
    topTools: topToolsRaw.map((item) => {
      const t = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        name: sanitizeText(t.name, 24, 'Tool'),
        count: Math.round(clampNum(t.count, 0, 10_000_000)),
      };
    }),
    coverage: coverageRaw.map((item) => {
      const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const q = c.quality === 'exact' || c.quality === 'mixed' || c.quality === 'estimated'
        ? c.quality
        : 'exact';
      return {
        agent: sanitizeText(c.agent, 24, 'agent'),
        days: Math.round(clampNum(c.days, 0, 366)),
        quality: q,
      };
    }),
  };
}

// Persistent local snapshot store with built-in peer benchmark wrap for Head-to-Head Compare
const wrapStore = new Map<string, StoredWrapRecord>();

const MAX_STORED_WRAPS = 2000;

const DEMO_PEER_WRAP: StoredWrapRecord = {
  slug: 'peer26a',
  createdAt: '2026-12-10T18:00:00.000Z',
  deleteTokenHash: '',
  payload: {
    v: 1,
    year: 2026,
    handle: 'benchmark26',
    fullName: '2026 Benchmark Stack',
    archetypeTitle: 'The Terminal Tactician',
    archetypeReason: 'Bash tool calls outnumber Edit calls across 284 active days',
    totalTokens: 518_400_000,
    totalSessions: 612,
    activeDays: 284,
    longestStreakDays: 42,
    cacheHitRatePct: 76.4,
    peakHour: 23,
    hideCosts: false,
    apiEquivalentUsd: 1742.5,
    cacheSavingsUsd: 1120.0,
    topAgents: [
      { id: 'codex', label: 'OpenAI Codex CLI', sharePct: 44.2, tokens: 229_100_000 },
      { id: 'claude-code', label: 'Claude Code', sharePct: 33.8, tokens: 175_200_000 },
      { id: 'antigravity', label: 'Google Antigravity', sharePct: 16.5, tokens: 85_500_000 },
      { id: 'cursor', label: 'Cursor', sharePct: 5.5, tokens: 28_600_000 },
    ],
    topModels: [
      { name: 'GPT-5.3 Codex', tokens: 229_100_000 },
      { name: 'Claude Opus 4.6', tokens: 175_200_000 },
      { name: 'Gemini 3.1 Pro', tokens: 85_500_000 },
    ],
    topTools: [
      { name: 'Bash', count: 4820 },
      { name: 'Edit', count: 3110 },
      { name: 'Read', count: 2940 },
      { name: 'Grep', count: 1410 },
    ],
    coverage: [
      { agent: 'codex', days: 332, quality: 'exact' },
      { agent: 'claude-code', days: 30, quality: 'exact' },
      { agent: 'antigravity', days: 190, quality: 'exact' },
      { agent: 'cursor', days: 145, quality: 'mixed' },
    ],
  },
};

function loadStoreFromDisk(): void {
  wrapStore.set(DEMO_PEER_WRAP.slug, DEMO_PEER_WRAP);
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as StoredWrapRecord[];
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec?.slug && SLUG_RE.test(rec.slug) && rec.payload) {
          wrapStore.set(rec.slug, rec);
        }
      }
    }
  } catch {
    // Ignore corrupted cache file on boot
  }
}

function persistStoreToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const records = Array.from(wrapStore.values()).filter((r) => r.slug !== DEMO_PEER_WRAP.slug);
    fs.writeFileSync(STORE_PATH, JSON.stringify(records, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only ephemeral containers
  }
}

function renderDynamicOgSvg(p: PublishedWrapPayload): string {
  const topAgent = p.topAgents[0]?.label ?? 'Multi-Agent Fleet';
  const tokensText = formatCompact(p.totalTokens);
  const title = escapeXml(`${p.fullName} · 2026 Agent Wrapped`);
  const handle = escapeXml(`@${p.handle}`);
  const archetype = escapeXml(p.archetypeTitle);
  const reason = escapeXml(p.archetypeReason);
  const leadAgent = escapeXml(topAgent);
  const costText = !p.hideCosts && p.apiEquivalentUsd !== undefined
    ? `$${Math.round(p.apiEquivalentUsd).toLocaleString('en-US')}`
    : 'Private';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#1841C4"/>
  <rect x="28" y="28" width="1144" height="574" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>
  <circle cx="960" cy="315" r="145" fill="none" stroke="#FFD147" stroke-width="2.5" stroke-opacity="0.7"/>
  <circle cx="960" cy="315" r="95" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.45"/>

  <text x="72" y="92" font-family="ui-monospace, Menlo, monospace" font-size="16" fill="#FFFFFF" fill-opacity="0.75" letter-spacing="3">AGENTWRAPPED · 2026</text>
  <text x="1128" y="92" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="16" fill="#FFFFFF" fill-opacity="0.75">${handle}</text>

  <text x="72" y="168" font-family="Georgia, serif" font-size="30" font-weight="600" fill="#FFFFFF">${title}</text>
  <text x="72" y="294" font-family="Georgia, serif" font-size="116" font-weight="800" fill="#FFFFFF">${escapeXml(tokensText)}</text>
  <text x="72" y="340" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" fill="#FFFFFF" fill-opacity="0.8">tokens · ${p.activeDays} active days · ${p.longestStreakDays}-day peak streak</text>

  <text x="72" y="422" font-family="Georgia, serif" font-size="34" font-weight="700" fill="#FFD147">${archetype}</text>
  <text x="72" y="458" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" fill="#FFFFFF" fill-opacity="0.78">${reason}</text>

  <text x="72" y="552" font-family="ui-monospace, Menlo, monospace" font-size="15" fill="#FFFFFF" fill-opacity="0.72">npx @abdullahsajid0/agent-wrap@latest · github.com/abdullahsajid0/AgentWrapped</text>

  <text x="740" y="518" font-family="ui-monospace, Menlo, monospace" font-size="13" fill="#FFFFFF" fill-opacity="0.65">LEAD AGENT</text>
  <text x="740" y="552" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">${leadAgent}</text>

  <text x="955" y="518" font-family="ui-monospace, Menlo, monospace" font-size="13" fill="#FFFFFF" fill-opacity="0.65">CACHE HIT · VALUE</text>
  <text x="955" y="552" font-family="ui-monospace, Menlo, monospace" font-size="22" font-weight="700" fill="#FFD147">${p.cacheHitRatePct.toFixed(1)}% · ${escapeXml(costText)}</text>
</svg>`;
}

function injectOgMeta(html: string, meta: { title: string; description: string; imageUrl: string }): string {
  const tags = [
    `<meta property="og:title" content="${escapeXml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeXml(meta.description)}" />`,
    `<meta property="og:image" content="${escapeXml(meta.imageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeXml(meta.title)}" />`,
    `<meta name="twitter:image" content="${escapeXml(meta.imageUrl)}" />`,
  ].join('\n    ');

  return html.replace('<head>', `<head>\n    ${tags}`);
}

async function startServer(): Promise<void> {
  loadStoreFromDisk();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Strict 4 KB cap on Publish JSON payloads (matching blueprint security rule)
  app.use('/api/wraps', express.json({ limit: '4kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, wrapsCount: wrapStore.size });
  });

  // POST /api/wraps — Opt-in Publish returning short slug + one-time revocation deleteToken
  app.post('/api/wraps', (req, res) => {
    const payload = validateAndSanitizePayload(req.body);
    if (!payload) {
      res.status(400).json({ error: 'Invalid or malformed wrap summary payload.' });
      return;
    }

    let slug = generateSlug();
    while (wrapStore.has(slug)) {
      slug = generateSlug();
    }

    const deleteToken = randomBytes(24).toString('hex');
    const record: StoredWrapRecord = {
      slug,
      createdAt: new Date().toISOString(),
      deleteTokenHash: sha256Hex(deleteToken),
      payload,
    };

    if (wrapStore.size >= MAX_STORED_WRAPS) {
      const oldestKey = Array.from(wrapStore.keys()).find((k) => k !== DEMO_PEER_WRAP.slug);
      if (oldestKey) wrapStore.delete(oldestKey);
    }

    wrapStore.set(slug, record);
    persistStoreToDisk();

    res.status(201).json({
      slug,
      sharePath: `/s/${slug}`,
      ogImagePath: `/api/og/${slug}`,
      compareWithPeerPath: `/compare/${slug}/${DEMO_PEER_WRAP.slug}`,
      deleteToken,
      payloadBytes: Buffer.byteLength(JSON.stringify(payload), 'utf8'),
    });
  });

  // GET /api/wraps/:slug — Fetch published redacted wrap summary
  app.get('/api/wraps/:slug', (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (!SLUG_RE.test(slug)) {
      res.status(400).json({ error: 'Invalid wrap slug.' });
      return;
    }
    const found = wrapStore.get(slug);
    if (!found) {
      res.status(404).json({ error: 'Published wrap not found or was revoked.' });
      return;
    }
    res.json({
      slug: found.slug,
      createdAt: found.createdAt,
      payload: found.payload,
    });
  });

  // DELETE /api/wraps/:slug — Instant revocation verified via SHA-256 + timingSafeEqual
  app.delete('/api/wraps/:slug', (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (!SLUG_RE.test(slug) || slug === DEMO_PEER_WRAP.slug) {
      res.status(400).json({ error: 'Invalid wrap slug.' });
      return;
    }
    const found = wrapStore.get(slug);
    if (!found) {
      res.status(404).json({ error: 'Wrap not found.' });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(req.headers['x-delete-token'] || '').trim();
    const token = bearerToken || headerToken;
    if (!token) {
      res.status(401).json({ error: 'Missing revocation token.' });
      return;
    }

    const providedHash = Buffer.from(sha256Hex(token), 'utf8');
    const expectedHash = Buffer.from(found.deleteTokenHash, 'utf8');
    if (
      providedHash.length !== expectedHash.length ||
      !timingSafeEqual(providedHash, expectedHash)
    ) {
      res.status(403).json({ error: 'Invalid revocation token.' });
      return;
    }

    wrapStore.delete(slug);
    persistStoreToDisk();
    res.json({ ok: true, revoked: slug });
  });

  // GET /api/og/:slug — Immutable CDN-cached 1200x630 dynamic social card
  app.get('/api/og/:slug', (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (!SLUG_RE.test(slug)) {
      res.status(400).send('Invalid slug');
      return;
    }
    const found = wrapStore.get(slug);
    if (!found) {
      res.status(404).send('Not found');
      return;
    }
    const svg = renderDynamicOgSvg(found.payload);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(svg);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api/')) {
        return next();
      }
      try {
        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        template = await vite.transformIndexHtml(req.originalUrl, template);

        const shareMatch = req.path.match(/^\/s\/([a-z0-9]{6,12})$/i);
        if (shareMatch) {
          const found = wrapStore.get(shareMatch[1].toLowerCase());
          if (found) {
            const p = found.payload;
            const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
            const imageUrl = appUrl ? `${appUrl}/api/og/${found.slug}` : `/api/og/${found.slug}`;
            template = injectOgMeta(template, {
              title: `${p.fullName} (@${p.handle}) — ${formatCompact(p.totalTokens)} Tokens · AgentWrapped 2026`,
              description: `${p.archetypeTitle} · ${p.activeDays} active days · ${p.cacheHitRatePct}% prompt cache hit rate.`,
              imageUrl,
            });
          }
        }

        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));

    app.use((req, res) => {
      let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
      const shareMatch = req.path.match(/^\/s\/([a-z0-9]{6,12})$/i);
      if (shareMatch) {
        const found = wrapStore.get(shareMatch[1].toLowerCase());
        if (found) {
          const p = found.payload;
          const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
          const imageUrl = appUrl ? `${appUrl}/api/og/${found.slug}` : `/api/og/${found.slug}`;
          html = injectOgMeta(html, {
            title: `${p.fullName} (@${p.handle}) — ${formatCompact(p.totalTokens)} Tokens · AgentWrapped 2026`,
            description: `${p.archetypeTitle} · ${p.activeDays} active days · ${p.cacheHitRatePct}% prompt cache hit rate.`,
            imageUrl,
          });
        }
      }
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgentWrapped 2026 running at http://localhost:${PORT} (listening on 0.0.0.0:${PORT})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
