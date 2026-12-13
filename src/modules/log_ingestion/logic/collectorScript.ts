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
 * Generates a self-contained downloadable scanner script (no external packages needed).
 * Strips all prompts and code — exports ONLY numeric token totals, timestamps, models, and folder names.
 */
export function buildLocalCollectorScript(selectedAgents: AgentId[], shell: ShellKind): string {
  if (shell === 'windows') {
    const pathArray = getWindowsPaths(selectedAgents).join(', ');
    return `# AgentPass 2026 — Local Privacy-First Scanner (Windows PowerShell)
# Reads ONLY token counts, dates, model names, and project folder names.
# Zero prompts, zero source code, zero internet access.

$OutFile = "$HOME\\Desktop\\my-2026-wrapped.json"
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
# AgentPass 2026 — Local Privacy-First Scanner (macOS / Linux)
# Reads ONLY token counts, dates, model names, and project folder names.
# Zero prompts, zero source code, zero internet access.

set -euo pipefail
OUT_FILE="$HOME/Desktop/my-2026-wrapped.json"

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
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (full.endsWith(".jsonl") || full.endsWith(".json")) parseFile(full);
  }
}

function parseFile(file) {
  const agent = detectAgent(file);
  const project = path.basename(path.dirname(file));
  const raw = fs.readFileSync(file, "utf8");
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
 * Compact 1-line copy-and-paste command for Terminal / PowerShell
 * that runs locally with zero external installs and writes my-2026-wrapped.json to Desktop.
 */
export function buildOneLineScanCommand(selectedAgents: AgentId[], shell: ShellKind): string {
  if (shell === 'windows') {
    const pathArray = getWindowsPaths(selectedAgents).join(',');
    return `powershell -NoProfile -Command "$o='$HOME\\Desktop\\my-2026-wrapped.json';$r=@();foreach($d in @(${pathArray})){if(Test-Path $d){Get-ChildItem $d -Recurse -Include *.jsonl,*.json -EA 0|ForEach-Object{$f=$_.FullName;$p=Split-Path -Leaf (Split-Path -Parent $f);foreach($l in Get-Content $f -EA 0){if($l -match 'token'){try{$j=$l|ConvertFrom-Json;$u=$j.message.usage;if(!$u){$u=$j.payload.info.last_token_usage};if(!$u){$u=$j.tokens};if(!$u){$u=$j.usage};if($u){$r+=[pscustomobject]@{agent=$f;model=$j.model;timestamp=$j.timestamp;inputTokens=[int]($u.input_tokens+$u.input+$u.prompt_tokens);outputTokens=[int]($u.output_tokens+$u.output+$u.completion_tokens);cacheCreationTokens=[int]($u.cache_creation_input_tokens+$u.cacheCreationTokens);cachedTokens=[int]($u.cache_read_input_tokens+$u.cached_input_tokens+$u.cached);reasoningTokens=[int]($u.reasoning_output_tokens+$u.thoughts);project=$p}}}catch{}}}}}};@{year=2026;records=$r}|ConvertTo-Json -Depth 4|Set-Content $o -Encoding UTF8;Write-Host ('Saved '+$r.Count+' records to '+$o)"`;
  }

  const dirList = getMacLinuxPaths(selectedAgents).join(' ');
  return `node -e 'const fs=require("fs"),p=require("path"),out=process.argv[1],r=[];const w=d=>{if(!fs.existsSync(d))return;for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=p.join(d,e.name);if(e.isDirectory())w(f);else if(/\\.jsonl?$/.test(f)){const pr=p.basename(p.dirname(f)),raw=fs.readFileSync(f,"utf8");for(const l of f.endsWith(".jsonl")?raw.split(/\\r?\\n/):[raw]){if(!l.includes("token"))continue;try{const o=JSON.parse(l),u=o?.message?.usage||o?.payload?.info?.last_token_usage||o?.tokens||o?.usage;if(!u)continue;const i=+(u.input_tokens||u.input||u.prompt_tokens||0),ou=+(u.output_tokens||u.output||u.completion_tokens||0),cw=+(u.cache_creation_input_tokens||u.cacheCreationTokens||0),cr=+(u.cache_read_input_tokens||u.cached_input_tokens||u.cached||0),re=+(u.reasoning_output_tokens||u.thoughts||0);if(i+ou+cr+re>0)r.push({agent:f,model:o?.message?.model||o?.model||"local-model",timestamp:o?.timestamp||new Date(fs.statSync(f).mtimeMs).toISOString(),inputTokens:i,outputTokens:ou,cacheCreationTokens:cw,cachedTokens:cr,reasoningTokens:re,project:pr})}catch{}}}}};process.argv.slice(2).forEach(w);fs.writeFileSync(out,JSON.stringify({year:2026,records:r}));console.log("Saved "+r.length+" records -> "+out)' "$HOME/Desktop/my-2026-wrapped.json" ${dirList}`;
}
