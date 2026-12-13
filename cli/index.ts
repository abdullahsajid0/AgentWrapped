#!/usr/bin/env node
/**
 * AgentPass 2026 — Hybrid Local CLI (Zero-Install Local Telemetry -> Interactive Web Story)
 *
 * Security & Privacy Guarantees:
 * - Opens local agent files strictly read-only; discards prompts/code/tool args immediately.
 * - Binds loopback preview server strictly to 127.0.0.1 on OS-assigned port (port: 0).
 * - Requires per-run random hex token passed via URL fragment (#token=...), verified via timingSafeEqual.
 * - Zero Access-Control-Allow-Origin: * headers, zero outbound network requests by default.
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
  year: number;
  sinceMs: number;
  untilMs: number;
  redact: boolean;
  noCost: boolean;
  jsonOut: boolean;
  htmlOut: boolean;
  openBrowser: boolean;
  outFile?: string;
}

function parseFlags(argv: string[]): CliFlags {
  const yearIdx = argv.indexOf('--year');
  const year = yearIdx !== -1 && argv[yearIdx + 1] ? Number(argv[yearIdx + 1]) || 2026 : 2026;
  const sinceIdx = argv.indexOf('--since');
  const untilIdx = argv.indexOf('--until');
  const outIdx = argv.indexOf('--out');

  const sinceMs =
    sinceIdx !== -1 && argv[sinceIdx + 1]
      ? Date.parse(argv[sinceIdx + 1]) || Date.UTC(year, 0, 1)
      : Date.UTC(year, 0, 1);
  const untilMs =
    untilIdx !== -1 && argv[untilIdx + 1]
      ? Date.parse(argv[untilIdx + 1]) || Date.UTC(year, 11, 31, 23, 59, 59)
      : Date.UTC(year, 11, 31, 23, 59, 59);

  return {
    year,
    sinceMs,
    untilMs,
    redact: !argv.includes('--no-redact'),
    noCost: argv.includes('--no-cost'),
    jsonOut: argv.includes('--json'),
    htmlOut: argv.includes('--html'),
    openBrowser: !argv.includes('--no-open'),
    outFile: outIdx !== -1 ? argv[outIdx + 1] : undefined,
  };
}

function toSessionRecord(ev: CanonicalUsageEvent, idx: number): SessionRecord {
  return {
    id: `local-${ev.agent}-${idx}`,
    sourceId: 'local-cli-scan',
    agent: ev.agent,
    model: ev.model,
    timestamp: new Date(ev.timestampMs).toISOString(),
    inputTokens: ev.freshInputTokens + ev.cacheReadTokens,
    outputTokens: ev.outputTokens,
    cacheCreationTokens: ev.cacheCreateTokens,
    cachedTokens: ev.cacheReadTokens,
    reasoningTokens: ev.reasoningTokens,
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
  const redactor = new ProjectRedactor();
  const sessionSalt = randomBytes(16).toString('hex');
  const allEvents: CanonicalUsageEvent[] = [];

  if (!flags.jsonOut) {
    console.log(`\nAgentPass ${flags.year} — 100% Local AI Agent Scanner`);
    console.log('Read-only scan · Zero prompts or code leave your machine\n');
  }

  for (const adapter of TIER_1_ADAPTERS) {
    const sources = await adapter.discoverSources(process.env, process.platform);
    let count = 0;
    for await (const ev of adapter.parse(sources, {
      sinceMs: flags.sinceMs,
      untilMs: flags.untilMs,
      redactProjects: flags.redact,
      redactor,
      sessionSalt,
    })) {
      allEvents.push(ev);
      count += 1;
    }
    if (!flags.jsonOut) {
      console.log(
        `  [${count > 0 ? 'OK' : '--'}] ${adapter.displayName.padEnd(20)} ${String(count).padStart(6)} turns  (${sources.length} sources)`
      );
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

  // Always offer desktop file drop compatibility when --out is specified
  if (flags.outFile) {
    fs.writeFileSync(flags.outFile, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`\nSaved sanitized summary -> ${flags.outFile}`);
    return;
  }

  if (flags.htmlOut || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    const outPath = path.join(os.homedir(), 'Desktop', `my-${flags.year}-wrapped.json`);
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`\nSaved sanitized ${flags.year} Wrapped dataset -> ${outPath}`);
    console.log('Drop this file into AgentPass 2026 (Add Data) to explore your interactive Wrapped.\n');
    return;
  }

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

    // Strict static asset path confinement inside DIST_DIR
    const cleanRel = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
    const resolved = path.resolve(DIST_DIR, cleanRel);
    const isInside = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path.sep);
    const targetFile = isInside && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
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
    console.log(`\nLocal preview ready (127.0.0.1 only, zero cloud upload):`);
    console.log(`  ${url}\n`);
    console.log('Press Ctrl+C to stop.');
    resetIdle(server);
    if (flags.openBrowser) {
      openUrlInBrowser(url);
    }
  });

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

run().catch((err) => {
  console.error('AgentPass local scan failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
