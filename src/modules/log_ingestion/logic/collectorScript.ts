import type { AgentId } from '../../../core/models/domain';

export type ShellKind = 'mac-linux' | 'windows';

export const SCANNABLE_AGENTS: ReadonlyArray<{
  id: AgentId;
  shortName: string;
  folderHintMac: string;
  folderHintWin: string;
}> = [
  {
    id: 'antigravity',
    shortName: 'Antigravity',
    folderHintMac: '~/.gemini/antigravity',
    folderHintWin: '%USERPROFILE%\\.gemini\\antigravity',
  },
  {
    id: 'claude-code',
    shortName: 'Claude Code',
    folderHintMac: '~/.claude/projects',
    folderHintWin: '%USERPROFILE%\\.claude\\projects',
  },
  {
    id: 'codex',
    shortName: 'Codex CLI',
    folderHintMac: '~/.codex/sessions',
    folderHintWin: '%USERPROFILE%\\.codex\\sessions',
  },
  {
    id: 'gemini-cli',
    shortName: 'Gemini CLI',
    folderHintMac: '~/.gemini/tmp',
    folderHintWin: '%USERPROFILE%\\.gemini\\tmp',
  },
  {
    id: 'cursor',
    shortName: 'Cursor',
    folderHintMac: '~/Library/Application Support/Cursor/User',
    folderHintWin: '%APPDATA%\\Cursor\\User',
  },
  {
    id: 'windsurf',
    shortName: 'Windsurf',
    folderHintMac: '~/.codeium/windsurf',
    folderHintWin: '%USERPROFILE%\\.codeium\\windsurf',
  },
  {
    id: 'opencode',
    shortName: 'OpenCode',
    folderHintMac: '~/.local/share/opencode',
    folderHintWin: '%USERPROFILE%\\.local\\share\\opencode',
  },
];

function getMacLinuxPaths(selectedAgents: AgentId[]): string[] {
  const active = new Set(selectedAgents);
  const dirs: string[] = [];
  if (active.has('antigravity')) dirs.push('"$HOME/.gemini/antigravity"');
  if (active.has('claude-code')) dirs.push('"$HOME/.claude/projects"');
  if (active.has('codex')) dirs.push('"$HOME/.codex/sessions"');
  if (active.has('gemini-cli')) dirs.push('"$HOME/.gemini/tmp"');
  if (active.has('cursor')) dirs.push('"$HOME/Library/Application Support/Cursor/User"');
  if (active.has('windsurf')) dirs.push('"$HOME/.codeium/windsurf"');
  if (active.has('opencode')) dirs.push('"$HOME/.local/share/opencode"');
  return dirs.length > 0 ? dirs : ['"$HOME/.claude/projects"', '"$HOME/.codex/sessions"'];
}

function getWindowsPaths(selectedAgents: AgentId[]): string[] {
  const active = new Set(selectedAgents);
  const dirs: string[] = [];
  if (active.has('antigravity')) dirs.push('"$HOME\\.gemini\\antigravity"');
  if (active.has('claude-code')) dirs.push('"$HOME\\.claude\\projects"');
  if (active.has('codex')) dirs.push('"$HOME\\.codex\\sessions"');
  if (active.has('gemini-cli')) dirs.push('"$HOME\\.gemini\\tmp"');
  if (active.has('cursor')) dirs.push('"$env:APPDATA\\Cursor\\User"');
  if (active.has('windsurf')) dirs.push('"$HOME\\.codeium\\windsurf"');
  if (active.has('opencode')) dirs.push('"$HOME\\.local\\share\\opencode"');
  return dirs.length > 0 ? dirs : ['"$HOME\\.claude\\projects"', '"$HOME\\.codex\\sessions"'];
}

/**
 * Generates a self-contained downloadable scanner script (zero npm/npx needed).
 * Strips all prompts and code — exports ONLY numeric token totals, timestamps, models, and folder names.
 */
export function buildLocalCollectorScript(selectedAgents: AgentId[], shell: ShellKind): string {
  if (shell === 'windows') {
    const pathArray = getWindowsPaths(selectedAgents).join(', ');
    return `# AgentWrapped 2026 — Local Privacy-First Scanner (Windows PowerShell)
# Reads ONLY token counts, dates, model names, and project folder names.
# Zero prompts, zero source code, zero internet access.

$DesktopDir = if (Test-Path "$HOME\\Desktop") { "$HOME\\Desktop" } elseif (Test-Path "$HOME\\OneDrive\\Desktop") { "$HOME\\OneDrive\\Desktop" } else { (Get-Location).Path }
$OutFile = Join-Path $DesktopDir "my-2026-wrapped.json"
$Roots = @(${pathArray})
$Records = New-Object System.Collections.Generic.List[Object]

foreach ($Root in $Roots) {
  if (-not (Test-Path $Root)) { continue }
  Get-ChildItem -Path $Root -Recurse -Include *.jsonl,*.json -ErrorAction SilentlyContinue | ForEach-Object {
    $File = $_.FullName
    $Agent = if ($File -match 'antigravity') { 'antigravity' }
             elseif ($File -match 'codex') { 'codex' }
             elseif ($File -match 'claude') { 'claude-code' }
             elseif ($File -match 'gemini') { 'gemini-cli' }
             elseif ($File -match 'cursor') { 'cursor' }
             elseif ($File -match 'windsurf') { 'windsurf' }
             elseif ($File -match 'opencode') { 'opencode' }
             else { 'custom' }

    foreach ($Line in Get-Content $File -ErrorAction SilentlyContinue) {
      if ($Line -notmatch 'token') { continue }
      try {
        $Obj = $Line | ConvertFrom-Json -ErrorAction Stop
        $Usage = $Obj.message.usage
        if (-not $Usage) { $Usage = $Obj.payload.info.last_token_usage }
        if (-not $Usage) { $Usage = $Obj.tokens }
        if (-not $Usage) { $Usage = $Obj.usage }
        if ($Usage) {
          $Records.Add([PSCustomObject]@{
            agent = $Agent
            model = ($Obj.message.model, $Obj.model, 'detected-model' | Where-Object { $_ })[0]
            timestamp = ($Obj.timestamp, $_.LastWriteTime.ToString('o') | Where-Object { $_ })[0]
            inputTokens = [int]($Usage.input_tokens + $Usage.input + $Usage.prompt_tokens)
            outputTokens = [int]($Usage.output_tokens + $Usage.output + $Usage.completion_tokens)
            cacheCreationTokens = [int]($Usage.cache_creation_input_tokens + $Usage.cacheCreationTokens)
            cachedTokens = [int]($Usage.cache_read_input_tokens + $Usage.cached_input_tokens + $Usage.cached)
            reasoningTokens = [int]($Usage.reasoning_output_tokens + $Usage.thoughts)
            project = Split-Path -Leaf (Split-Path -Parent $File)
          })
        }
      } catch { }
    }
  }
}

@{ generatedAt = (Get-Date).ToString('o'); year = 2026; records = $Records } |
  ConvertTo-Json -Depth 4 | Set-Content -Path $OutFile -Encoding UTF8
Write-Host "Done! Saved $($Records.Count) private 2026 records to $OutFile"
`;
  }

  const dirList = getMacLinuxPaths(selectedAgents).join(' ');
  return `#!/usr/bin/env bash
# AgentWrapped 2026 — Local Privacy-First Scanner (macOS / Linux)
# Reads ONLY token counts, dates, model names, and project folder names.
# Zero prompts, zero source code, zero internet access.

set -euo pipefail
OUT_DIR="$HOME/Desktop"
[ -d "$OUT_DIR" ] || OUT_DIR="$PWD"
OUT_FILE="$OUT_DIR/my-2026-wrapped.json"

node -e '
const fs = require("fs");
const path = require("path");
const outFile = process.argv[1];
const dirs = process.argv.slice(2);
const records = [];

function detectAgent(p) {
  const s = p.toLowerCase();
  if (s.includes("antigravity")) return "antigravity";
  if (s.includes("codex")) return "codex";
  if (s.includes("claude")) return "claude-code";
  if (s.includes("gemini")) return "gemini-cli";
  if (s.includes("cursor")) return "cursor";
  if (s.includes("windsurf")) return "windsurf";
  if (s.includes("opencode")) return "opencode";
  return "custom";
}

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (full.endsWith(".jsonl") || full.endsWith(".json")) parseFile(full);
  }
}

function parseFile(file) {
  const agent = detectAgent(file);
  const project = path.basename(path.dirname(file));
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); } catch { return; }
  const lines = file.endsWith(".jsonl") ? raw.split(/\\r?\\n/) : [raw];
  for (const line of lines) {
    if (!line.includes("token")) continue;
    try {
      const obj = JSON.parse(line);
      const u = obj?.message?.usage || obj?.payload?.info?.last_token_usage || obj?.tokens || obj?.usage;
      if (!u) continue;
      const inputTokens = Number(u.input_tokens || u.input || u.prompt_tokens || 0);
      const outputTokens = Number(u.output_tokens || u.output || u.completion_tokens || 0);
      const cacheCreationTokens = Number(u.cache_creation_input_tokens || u.cacheCreationTokens || 0);
      const cachedTokens = Number(u.cache_read_input_tokens || u.cached_input_tokens || u.cached || 0);
      const reasoningTokens = Number(u.reasoning_output_tokens || u.thoughts || 0);
      if (inputTokens + outputTokens + cachedTokens + reasoningTokens > 0) {
        records.push({
          agent,
          model: obj?.message?.model || obj?.model || "local-model",
          timestamp: obj?.timestamp || new Date(fs.statSync(file).mtimeMs).toISOString(),
          inputTokens, outputTokens, cacheCreationTokens, cachedTokens, reasoningTokens,
          sessions: 1,
          toolCalls: Array.isArray(obj?.message?.content) ? obj.message.content.filter(c => c?.type === "tool_use").length : 0,
          project
        });
      }
    } catch {}
  }
}

dirs.forEach(walk);
fs.writeFileSync(outFile, JSON.stringify({ year: 2026, records }, null, 2));
console.log("Done! Saved " + records.length + " private 2026 records -> " + outFile);
' "$OUT_FILE" ${dirList}
`;
}

/**
 * Clean, cross-platform 1-line `npx` command backed by the bundled ESM CLI
 * (`bin/agent-wrapped.mjs` in https://github.com/abdullahsajid0/AgentWrapped).
 * Works identically on macOS Terminal, Linux bash/zsh, and Windows PowerShell/CMD.
 */
export function buildOneLineScanCommand(selectedAgents: AgentId[], _shell?: ShellKind): string {
  const base = 'npx -y github:abdullahsajid0/AgentWrapped';
  const allCount = SCANNABLE_AGENTS.length;
  if (selectedAgents.length === 0 || selectedAgents.length >= allCount) {
    return base;
  }
  return `${base} --agents ${selectedAgents.join(',')}`;
}
