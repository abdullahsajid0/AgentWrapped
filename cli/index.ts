#!/usr/bin/env node
/**
 * AgentWrapped (`AgentPass 2026`) — Zero-Install Local CLI
 * Run in one line: npx -y github:abdullahsajid0/AgentWrapped
 *
 * Security & Privacy Guarantees:
 * - Opens local agent files strictly read-only; discards prompts/code/tool args immediately.
 * - Binds loopback preview server strictly to 127.0.0.1 on OS-assigned port (port: 0).
 * - Requires per-run random hex token passed via URL fragment (#token=...), verified via timingSafeEqual.
 * - Zero Access-Control-Allow-Origin: * headers, zero outbound network requests.
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { ProjectRedactor, type CanonicalUsageEvent } from '../src/core/telemetry/normalizer.ts';
import type { SessionRecord } from '../src/core/models/domain.ts';
import { TIER_1_ADAPTERS } from './adapters.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

interface CliFlags {
  help: boolean;
  year: number;
  sinceMs: number;
  untilMs: number;
  redact: boolean;
  noCost: boolean;
  jsonOut: boolean;
  htmlOut: boolean;
  openBrowser: boolean;
  outFile?: string;
  agentsFilter: Set<string> | null;
}

function parseFlags(argv: string[]): CliFlags {
  const help = argv.includes('--help') || argv.includes('-h');
  const yearIdx = argv.indexOf('--year');
  const year = yearIdx !== -1 && argv[yearIdx + 1] ? Number(argv[yearIdx + 1]) || 2026 : 2026;
  const sinceIdx = argv.indexOf('--since');
  const untilIdx = argv.indexOf('--until');
  const outIdx = argv.indexOf('--out');
  const agentsIdx = argv.indexOf('--agents');

  const sinceMs =
    sinceIdx !== -1 && argv[sinceIdx + 1]
      ? Date.parse(argv[sinceIdx + 1]) || Date.UTC(year, 0, 1)
      : Date.UTC(year, 0, 1);
  const untilMs =
    untilIdx !== -1 && argv[untilIdx + 1]
      ? Date.parse(argv[untilIdx + 1]) || Date.UTC(year, 11, 31, 23, 59, 59)
      : Date.UTC(year, 11, 31, 23, 59, 59);

  let agentsFilter: Set<string> | null = null;
  if (agentsIdx !== -1 && argv[agentsIdx + 1]) {
    const parsed = argv[agentsIdx + 1]
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (parsed.length > 0) agentsFilter = new Set(parsed);
  }

  return {
    help,
    year,
    sinceMs,
    untilMs,
    redact: !argv.includes('--no-redact'),
    noCost: argv.includes('--no-cost'),
    jsonOut: argv.includes('--json'),
    htmlOut: argv.includes('--html'),
    openBrowser: !argv.includes('--no-open'),
    outFile: outIdx !== -1 ? argv[outIdx + 1] : undefined,
    agentsFilter,
  };
}

function printHelp(): void {
  console.log(`
AgentWrapped 2026 — 100% Local AI Agents Wrapped Scanner
Repo: https://github.com/abdullahsajid0/AgentWrapped

Usage:
  npx @abdullahsajid0/agent-wrap@latest [options]

Options:
  --year <YYYY>         Target calendar year (default: 2026)
  --agents <list>       Comma-separated agents (claude-code,codex,antigravity,cursor,gemini-cli,windsurf,opencode)
  --since <YYYY-MM-DD>  Custom start date
  --until <YYYY-MM-DD>  Custom end date
  --no-redact           Keep workspace folder names instead of Project A, Project B
  --no-cost             Hide API-equivalent USD values
  --out <path>          Write sanitized JSON summary to a specific path and exit
  --json                Print sanitized JSON summary to stdout and exit
  --no-open             Do not auto-open the browser preview
  -h, --help            Show this help message
`);
}

function resolveDefaultOutputPath(year: number): string {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Desktop'),
    path.join(home, 'OneDrive', 'Desktop'),
    process.cwd(),
    home,
  ];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return path.join(dir, `my-${year}-wrapped.json`);
      }
    } catch {
      // Try next directory
    }
  }
  return path.resolve(`my-${year}-wrapped.json`);
}

function toSessionRecord(ev: CanonicalUsageEvent, idx: number): SessionRecord {
  // OpenAI Codex & Antigravity nest reasoning inside total outputTokens; split cleanly so
  // SessionRecord.outputTokens + SessionRecord.reasoningTokens never double-counts reasoning.
  const reasoning = Math.max(0, ev.reasoningTokens);
  const visibleOutput =
    reasoning > 0 && ev.outputTokens >= reasoning
      ? ev.outputTokens - reasoning
      : ev.outputTokens;

  return {
    id: `local-${ev.agent}-${idx}`,
    sourceId: 'local-cli-scan',
    agent: ev.agent,
    model: ev.model,
    timestamp: new Date(ev.timestampMs).toISOString(),
    // Total input tokens = fresh input + cache read + cache creation (matches Anthropic / ccusage accounting)
    inputTokens: ev.freshInputTokens + ev.cacheReadTokens + ev.cacheCreateTokens,
    outputTokens: visibleOutput,
    cacheCreationTokens: ev.cacheCreateTokens,
    cachedTokens: ev.cacheReadTokens,
    reasoningTokens: reasoning,
    sessions: 1,
    toolCalls: Math.max(1, ev.toolsUsed.length),
    project: ev.projectKey,
  };
}

function openUrlInBrowser(url: string): void {
  const platform = process.platform;
  if (platform === 'darwin') {
    execFile('open', [url], () => {});
  } else if (platform === 'win32') {
    execFile('cmd', ['/c', 'start', '', url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function renderFallbackLocalPage(opts: {
  year: number;
  savedPath: string;
  records: SessionRecord[];
}): string {
  const totalTokens = opts.records.reduce(
    (sum, r) => sum + r.inputTokens + r.outputTokens + r.reasoningTokens,
    0
  );
  const byAgent = new Map<string, number>();
  const activeDays = new Set<string>();
  for (const r of opts.records) {
    const t = r.inputTokens + r.outputTokens + r.reasoningTokens;
    byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + t);
    activeDays.add(r.timestamp.slice(0, 10));
  }
  const agentRows = Array.from(byAgent.entries())
    .sort((a, b) => b[1] - a[1])
    .map(
      ([agent, tok]) =>
        `<div class="row"><span>${escapeHtml(agent)}</span><strong>${escapeHtml(formatCompact(tok))} tokens</strong></div>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AgentWrapped ${opts.year} — Local Loopback Summary</title>
<style>
  body { margin:0; font-family: ui-sans-serif, system-ui, sans-serif; background:#F7F4EE; color:#181715; }
  .wrap { max-width: 720px; margin: 48px auto; padding: 32px; background:#fff; border:1px solid #e5e0d5; border-radius:14px; }
  .kicker { font-family: ui-monospace, Menlo, monospace; font-size:12px; color:#1B365D; letter-spacing:0.08em; text-transform:uppercase; }
  h1 { font-family: Georgia, serif; font-size:44px; margin:12px 0 6px; color:#1B365D; }
  p { color:#57534E; font-size:14px; line-height:1.6; }
  .grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:24px 0; padding:16px 0; border-top:1px solid #e7e5e4; border-bottom:1px solid #e7e5e4; }
  .stat span { display:block; font-size:12px; color:#78716C; }
  .stat strong { font-family: ui-monospace, Menlo, monospace; font-size:22px; }
  .rows { margin:16px 0 24px; }
  .row { display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed #e7e5e4; font-family: ui-monospace, Menlo, monospace; font-size:13px; }
  .actions { display:flex; flex-wrap:wrap; gap:10px; }
  button, a.btn { cursor:pointer; border-radius:8px; padding:10px 16px; font-size:13px; font-weight:600; text-decoration:none; border:1px solid #d6d3d1; background:#fff; color:#181715; }
  button.primary { background:#1B365D; color:#F7F4EE; border-color:#1B365D; }
  code { font-family: ui-monospace, Menlo, monospace; background:#FBF9F4; padding:2px 6px; border-radius:4px; font-size:12px; }
</style>
</head>
<body>
  <main class="wrap">
    <div class="kicker">AgentWrapped ${opts.year} · 127.0.0.1 Loopback Only · Zero Cloud Upload</div>
    <h1>${escapeHtml(formatCompact(totalTokens))} tokens</h1>
    <p>Sanitized local telemetry saved to <code>${escapeHtml(opts.savedPath)}</code>. Drop this JSON file into AgentWrapped 2026 (<strong>Upload JSON</strong>) to unlock your full 8-slide Wrapped and shareable posters.</p>
    <div class="grid">
      <div class="stat"><span>Turns Scanned</span><strong>${opts.records.length.toLocaleString('en-US')}</strong></div>
      <div class="stat"><span>Active Days</span><strong>${activeDays.size}</strong></div>
      <div class="stat"><span>Agents Found</span><strong>${byAgent.size}</strong></div>
    </div>
    <div class="rows">${agentRows || '<p>No local 2026 agent logs found in default folders.</p>'}</div>
    <div class="actions">
      <button class="primary" id="dlBtn">Download my-${opts.year}-wrapped.json</button>
      <a class="btn" href="https://github.com/abdullahsajid0/AgentWrapped" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
    </div>
  </main>
  <script>
    const hash = window.location.hash;
    const m = hash.match(/^#token=([a-f0-9]{32,128})$/i);
    const token = m ? m[1] : '';
    if (token) history.replaceState(null, '', window.location.pathname);
    document.getElementById('dlBtn').addEventListener('click', async () => {
      const res = await fetch('/api/local-summary', { headers: { 'X-AgentPass-Token': token } });
      if (!res.ok) return;
      const text = await res.text();
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-${opts.year}-wrapped.json';
      a.click();
      URL.revokeObjectURL(url);
    });
  </script>
</body>
</html>`;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function run(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }

  const redactor = new ProjectRedactor();
  const sessionSalt = randomBytes(16).toString('hex');
  const allEvents: CanonicalUsageEvent[] = [];

  const activeAdapters = flags.agentsFilter
    ? TIER_1_ADAPTERS.filter((a) => flags.agentsFilter!.has(a.id))
    : TIER_1_ADAPTERS;

  const useColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
  const c = {
    bold: (s: string) => (useColor ? `\x1b[1m${s}\x1b[0m` : s),
    dim: (s: string) => (useColor ? `\x1b[2m${s}\x1b[0m` : s),
    green: (s: string) => (useColor ? `\x1b[32m${s}\x1b[0m` : s),
    cyan: (s: string) => (useColor ? `\x1b[36m${s}\x1b[0m` : s),
    yellow: (s: string) => (useColor ? `\x1b[33m${s}\x1b[0m` : s),
  };

  if (!flags.jsonOut) {
    console.log('');
    console.log(c.bold(`  AgentWrapped ${flags.year}`) + c.dim('  ·  100% Local AI Coding Agent Scanner'));
    console.log(c.dim('  Read-only scan · Prompts, code diffs, and API keys never leave your device\n'));
  }

  let grandTotalTokens = 0;
  let activeAgentCount = 0;
  const activeDaySet = new Set<string>();

  for (const adapter of activeAdapters) {
    const sources = await adapter.discoverSources(process.env, process.platform);
    let count = 0;
    let agentTokens = 0;
    for await (const ev of adapter.parse(sources, {
      sinceMs: flags.sinceMs,
      untilMs: flags.untilMs,
      redactProjects: flags.redact,
      redactor,
      sessionSalt,
    })) {
      allEvents.push(ev);
      count += 1;
      agentTokens += ev.freshInputTokens + ev.cacheReadTokens + ev.cacheCreateTokens + ev.outputTokens;
      activeDaySet.add(new Date(ev.timestampMs).toISOString().slice(0, 10));
    }
    grandTotalTokens += agentTokens;
    if (count > 0) activeAgentCount += 1;

    if (!flags.jsonOut) {
      const badge = count > 0 ? c.green('●') : c.dim('○');
      const name = count > 0 ? c.bold(adapter.displayName.padEnd(20)) : c.dim(adapter.displayName.padEnd(20));
      const turns = `${String(count).padStart(6)} turns`;
      const tokStr = count > 0 ? formatCompact(agentTokens).padStart(8) : '       —';
      const srcStr = `${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`;
      const row = `  ${badge} ${name}  ${turns}  ${tokStr}  ${c.dim(`(${srcStr})`)}`;
      console.log(count > 0 ? row : c.dim(row));
    }
  }

  const records = allEvents.map(toSessionRecord);
  const payload = {
    generatedAt: new Date().toISOString(),
    year: flags.year,
    redacted: flags.redact,
    noCost: flags.noCost,
    recordCount: records.length,
    records,
  };

  if (flags.jsonOut) {
    const outJson = JSON.stringify(payload, null, 2);
    if (flags.outFile) {
      fs.writeFileSync(flags.outFile, outJson, 'utf8');
    } else {
      process.stdout.write(outJson + '\n');
    }
    return;
  }

  console.log('');
  if (records.length > 0) {
    console.log(
      `  ${c.cyan('Summary:')} ${c.bold(formatCompact(grandTotalTokens))} tokens across ` +
        `${c.bold(String(activeDaySet.size))} active days and ` +
        `${c.bold(String(activeAgentCount))} ${activeAgentCount === 1 ? 'agent' : 'agents'}`
    );
  } else {
    console.log(c.yellow(`  No ${flags.year} agent logs found in default local folders.`));
  }

  if (flags.outFile) {
    fs.writeFileSync(flags.outFile, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`  ${c.dim('Saved JSON:')} ${flags.outFile}\n`);
    return;
  }

  // Always write the drop-ready JSON file safely (Desktop -> OneDrive Desktop -> cwd)
  const savedPath = resolveDefaultOutputPath(flags.year);
  fs.writeFileSync(savedPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`  ${c.dim('Saved JSON:')} ${savedPath}`);

  if (flags.htmlOut || !flags.openBrowser) {
    console.log(c.dim('  Drop this file into AgentWrapped 2026 (Upload) to view your Wrapped.\n'));
    return;
  }

  const hasBuiltWebApp = fs.existsSync(path.join(DIST_DIR, 'index.html'));
  const fallbackHtml = hasBuiltWebApp
    ? ''
    : renderFallbackLocalPage({ year: flags.year, savedPath, records });

  // Start ephemeral loopback server strictly bound to 127.0.0.1 on random port (0)
  const runToken = randomBytes(24).toString('hex');
  const expectedBuf = Buffer.from(runToken, 'utf8');
  let idleTimer: NodeJS.Timeout | null = null;

  const resetIdle = (server: http.Server) => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      console.log('\nIdle timeout reached. Shutting down local loopback preview.');
      server.close();
    }, 15 * 60 * 1000);
  };

  const server = http.createServer((req, res) => {
    resetIdle(server);
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

    if (reqUrl.pathname === '/api/local-summary') {
      const provided = String(req.headers['x-agentpass-token'] || '');
      const providedBuf = Buffer.from(provided, 'utf8');
      if (
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
      ) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized local token' }));
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(payload));
      return;
    }

    if (!hasBuiltWebApp) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fallbackHtml);
      return;
    }

    // Strict static asset path confinement inside DIST_DIR
    const cleanRel = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
    const resolved = path.resolve(DIST_DIR, cleanRel);
    const isInside = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path.sep);
    const targetFile =
      isInside && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? resolved
        : path.join(DIST_DIR, 'index.html');

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(targetFile).pipe(res);
  });

  server.listen(0, '127.0.0.1', () => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') return;
    const url = `http://127.0.0.1:${addr.port}/#token=${runToken}`;
    console.log(`\n  ${c.green('Opening Wrapped in your browser:')}`);
    console.log(`  ${c.cyan(url)}\n`);
    console.log(c.dim('  Localhost only (127.0.0.1) · Press Ctrl+C to stop preview.\n'));
    resetIdle(server);
    openUrlInBrowser(url);
  });

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

run().catch((err) => {
  console.error('AgentWrapped local scan failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
