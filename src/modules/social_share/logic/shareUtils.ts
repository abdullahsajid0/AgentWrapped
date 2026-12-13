import type { AggregatedStats, AgentId, HolderProfile } from '../../../core/models/domain';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { formatCompactTokens, formatPercent } from '../../../core/utils/formatters';
import {
  PRINT_EDITIONS,
  SOCIAL_FORMATS,
  type PrintEditionId,
  type SocialFormat,
} from '../models/types';
import type { WrappedInsights } from './insightGenerator';
import { drawAgentIconOnCanvas } from './agentCanvasIcons';
import { buildMultiPagePdf, dataUrlToUint8Array } from './pdfBuilder';

export interface TailoredCommandOptions {
  source: 'npx' | 'github';
  selectedAgents: readonly AgentId[];
  allAgentCount: number;
  jsonOnly?: boolean;
  hideCosts?: boolean;
}

/**
 * Generates an exact one-line terminal command tailored to the user's selected
 * coding agents and privacy preferences.
 */
export function buildTailoredCliCommand(opts: TailoredCommandOptions): string {
  const base =
    opts.source === 'npx'
      ? PROJECT_META.npxPrimaryCommand
      : PROJECT_META.npxGithubCommand;

  const parts: string[] = [base];

  if (opts.selectedAgents.length > 0 && opts.selectedAgents.length < opts.allAgentCount) {
    parts.push(`--agents ${opts.selectedAgents.join(',')}`);
  }
  if (opts.hideCosts) {
    parts.push('--no-cost');
  }
  if (opts.jsonOnly) {
    parts.push('--out my-2026-wrapped.json');
  }

  return parts.join(' ');
}

export interface SocialCaptionInput {
  format: SocialFormat;
  stats: AggregatedStats;
  activeDays: number;
  cacheHitRatePct: number;
  archetypeTitle: string;
  isCarousel?: boolean;
  customLine?: string;
  builderGrade?: string;
}

/**
 * Generates a dynamic, telemetry-driven social caption tailored to the user's
 * actual usage patterns and target platform (TikTok, LinkedIn, or X).
 */
export function buildSocialCaption(input: SocialCaptionInput): string {
  const total = formatCompactTokens(input.stats.totalTokens);
  const topAgent = input.stats.agents[0]?.label ?? 'AI coding agents';
  const topAgentPct = Math.round(input.stats.agents[0]?.sharePct ?? 0);
  const agentCount = input.stats.agents.length;
  const topModelRaw = input.stats.models[0]?.model;
  const topModel = topModelRaw
    ? topModelRaw.replace(/-\d{8}$/, '').replace(/-/g, ' ')
    : null;
  const peak = input.stats.peakHourLabel;
  const peakHour = input.stats.peakHour;
  const isNight = peakHour >= 21 || peakHour <= 4;
  const isEarly = peakHour >= 5 && peakHour <= 9;
  const estLoc = formatCompactTokens(Math.max(1, Math.round(input.stats.outputTokens / 14)));
  const streak = input.stats.longestStreakDays;
  const busiestMonth = input.stats.busiestMonth?.label;
  const gradePart = input.builderGrade ? ` · Grade ${input.builderGrade}` : '';

  // Dynamic behavioral hook driven directly by the user's telemetry
  const behaviorHook =
    streak >= 21
      ? `${streak}-day peak streak.`
      : isNight
      ? `Peak flow at ${peak} (after-hours builder).`
      : isEarly
      ? `Peak flow at ${peak} before standup.`
      : input.cacheHitRatePct >= 65
      ? `${formatPercent(input.cacheHitRatePct)} prompt cache reuse.`
      : `~${estLoc} lines of code generated.`;

  const stackTag =
    agentCount >= 3
      ? `${agentCount} agents in rotation, led by ${topAgent} (${topAgentPct}%)`
      : `${topAgent} (${topAgentPct}%)`;

  if (input.format === 'tiktok') {
    const opener = input.isCarousel
      ? `My 2026 Year in Code (8 slides):`
      : `My 2026 Year in Code:`;
    return [
      `${opener} ${total} tokens across ${input.activeDays} days (${input.archetypeTitle}${gradePart}).`,
      `${stackTag} · ${behaviorHook}`,
      `100% local scan: npx -y github:abdullahsajid0/AgentWrapped #AgentWrapped #Coding #AI`,
    ].join(' ');
  }

  if (input.format === 'linkedin') {
    const stackList = input.stats.agents
      .slice(0, 3)
      .map((a) => `${a.label} (${Math.round(a.sharePct)}%)`)
      .join(' · ');

    const opener = input.isCarousel
      ? `I ran a local audit of my 2026 AI coding logs — swipe through all 8 slides.`
      : `I ran a local audit of my 2026 AI coding logs: ${total} tokens across ${input.activeDays} active days.`;

    const takeaway =
      agentCount >= 3
        ? `Biggest takeaway: no single tool did everything — ${agentCount} agents split the year, with ${topAgent} leading at ${topAgentPct}%.`
        : isNight
        ? `Biggest takeaway: most of my deep work happened late (${peak} peak) with a ${streak}-day longest streak.`
        : `Biggest takeaway: ${topAgent} carried ${topAgentPct}% of the workload${busiestMonth ? `, peaking in ${busiestMonth}` : ''}.`;

    return [
      opener,
      ``,
      `• Volume: ${total} tokens (~${estLoc} lines generated) across ${input.activeDays} days`,
      `• Archetype: ${input.archetypeTitle}${gradePart}`,
      `• Stack: ${stackList || topAgent}`,
      ...(topModel ? [`• Top model: ${topModel}`] : []),
      `• Prompt cache hit rate: ${formatPercent(input.cacheHitRatePct)}`,
      `• Peak hour & streak: ${peak} · ${streak}-day peak streak`,
      ``,
      takeaway,
      ``,
      `Scanned 100% locally on-device (zero prompts uploaded): npx -y github:abdullahsajid0/AgentWrapped`,
      `github.com/${PROJECT_META.githubSlug}`,
    ].join('\n');
  }

  // X (must stay <= 280 chars)
  const lead = input.isCarousel ? `My 2026 Year in Code (8 slides):` : `My 2026 Year in Code:`;
  const candidate = `${lead} ${total} tokens in ${input.activeDays}d — ${input.archetypeTitle}${gradePart}. ${stackTag}. ${behaviorHook} Run locally: npx -y github:abdullahsajid0/AgentWrapped`;
  if (candidate.length <= 280) return candidate;
  return `${lead} ${total} tokens in ${input.activeDays}d (${input.archetypeTitle}). Lead: ${topAgent} (${topAgentPct}%). Run locally: npx -y github:abdullahsajid0/AgentWrapped`.slice(0, 280);
}

function drawRoundedRectFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fill();
}

function drawWrappedPosterQuote(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
) {
  const words = text.split(/\s+/);
  let line = '';
  let count = 0;
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      count += 1;
      if (count >= maxLines) {
        ctx.fillText(`${line}…`, x, curY);
        return;
      }
      ctx.fillText(line, x, curY);
      curY += lineHeight;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, curY);
}

export interface SocialPosterRenderOptions {
  format: SocialFormat;
  edition: PrintEditionId;
  profile: HolderProfile;
  stats: AggregatedStats;
  activeDays: number;
  cacheHitRatePct: number;
  archetypeTitle: string;
  insights?: WrappedInsights;
  activeLine?: string;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Renders the exact Wrapped Poster onto an HTMLCanvasElement matching SocialPosterCard.
 * When `framed` is true (used for PDF export), frames the rounded card on a clean gallery
 * margin with soft specimen shadow so PDF viewers display the card cleanly instead of
 * stretching edge-to-edge full-screen.
 */
export function renderSocialPosterCanvas(
  opts: SocialPosterRenderOptions,
  layout: { framed?: boolean } = {}
): HTMLCanvasElement {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[0];
  const theme = PRINT_EDITIONS[opts.edition];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const W = spec.width;
  const H = spec.height;

  const masthead = opts.insights?.editionMasthead ?? '2026 Year in Code';
  const gradeBadge = opts.insights ? `GRADE ${opts.insights.builderGrade}` : 'GRADE S';
  const estLoc = formatCompactTokens(
    opts.insights?.estimatedLinesOfCode ?? Math.max(1, Math.round(opts.stats.outputTokens / 14))
  );
  const quoteLine =
    opts.activeLine?.trim() ||
    opts.insights?.usageSummaryLine ||
    opts.insights?.memeLines[0] ||
    `Peak coding velocity at ${opts.stats.peakHourLabel}.`;

  if (layout.framed) {
    // Clean gallery page surface with subtle margin + rounded card specimen shadow
    ctx.fillStyle = '#F3F3F1';
    ctx.fillRect(0, 0, W, H);
    const margin = opts.format === 'x' ? 36 : 56;
    const cardW = W - margin * 2;
    const cardH = H - margin * 2;
    const radius = opts.format === 'x' ? 24 : 32;

    ctx.save();
    ctx.shadowColor = 'rgba(17, 17, 17, 0.16)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    traceRoundedRect(ctx, margin, margin, cardW, cardH, radius);
    ctx.fillStyle = theme.bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceRoundedRect(ctx, margin, margin, cardW, cardH, radius);
    ctx.clip();
    ctx.translate(margin, margin);
    ctx.scale(cardW / W, cardH / H);
  }

  // Background paper fill
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // Inner rounded registration frame matching SocialPosterCard
  const pad = opts.format === 'x' ? 48 : 68;
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, pad / 2, pad / 2, W - pad, H - pad, 18);
  ctx.stroke();
  ctx.restore();

  const drawRadialSculpture = (cx: number, cy: number, scale: number) => {
    const maxHour = Math.max(1, ...opts.stats.hourly.map((h) => h.totalTokens));
    const maxMonth = Math.max(1, ...opts.stats.monthly.map((m) => m.totalTokens));

    ctx.save();
    ctx.strokeStyle = theme.ink;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 170 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 118 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    opts.stats.hourly.forEach((h, i) => {
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const r = (92 + (h.totalTokens / maxHour) * 74) * scale;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3 * scale;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    opts.stats.monthly.forEach((m, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2 + Math.PI / 12;
      const r = (68 + (m.totalTokens / maxMonth) * 52) * scale;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = theme.accentAlt;
    ctx.globalAlpha = 0.2;
    ctx.fill();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
    ctx.restore();

    opts.stats.hourly.forEach((h, i) => {
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const ratio = h.totalTokens / maxHour;
      const r1 = 56 * scale;
      const r2 = (64 + ratio * 104) * scale;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.strokeStyle = h.hour === opts.stats.peakHour ? theme.ink : theme.accent;
      ctx.globalAlpha = h.hour === opts.stats.peakHour ? 1 : 0.35 + ratio * 0.6;
      ctx.lineWidth = (h.hour === opts.stats.peakHour ? 4 : 2) * scale;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    });

    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 44 * scale, 0, Math.PI * 2);
    ctx.fill();

    let cursor = -Math.PI / 2;
    opts.stats.agents.slice(0, 5).forEach((a, idx) => {
      const sweep = Math.max(0.14, (a.sharePct / 100) * Math.PI * 2 - 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, 50 * scale, cursor, cursor + sweep);
      ctx.strokeStyle = idx === 0 ? theme.accent : idx === 1 ? theme.accentAlt : theme.ink;
      ctx.lineWidth = 6 * scale;
      ctx.lineCap = 'round';
      ctx.stroke();
      cursor += sweep + 0.08;
    });

    ctx.fillStyle = theme.mutedInk;
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(13 * scale)}px "Geist Mono", monospace`;
    ctx.fillText('PEAK', cx, cy - 6 * scale);
    ctx.fillStyle = theme.ink;
    ctx.font = `700 ${Math.round(16 * scale)}px "Geist Mono", monospace`;
    ctx.fillText(opts.stats.peakHourLabel, cx, cy + 16 * scale);
    ctx.textAlign = 'left';
  };

  const displayName = opts.profile.fullName.trim() || 'Your 2026 Wrapped';
  const handleText = opts.profile.handle.trim() ? `@${opts.profile.handle.replace(/^@/, '')}` : '';

  if (opts.format === 'x') {
    ctx.fillStyle = theme.ink;
    ctx.font = '800 24px "Geist", -apple-system, sans-serif';
    ctx.fillText(masthead, pad, pad + 26);

    const mastW = ctx.measureText(masthead).width;
    ctx.fillStyle = theme.surfaceTint;
    drawRoundedRectFill(ctx, pad + mastW + 16, pad + 3, 128, 30, 8);
    ctx.fillStyle = theme.accent;
    ctx.font = '700 15px "Geist Mono", monospace';
    ctx.fillText(gradeBadge, pad + mastW + 30, pad + 24);

    ctx.fillStyle = theme.mutedInk;
    ctx.textAlign = 'right';
    ctx.font = '600 18px "Geist Mono", monospace';
    ctx.fillText(handleText || '100% LOCAL', W - pad, pad + 24);
    ctx.textAlign = 'left';

    ctx.fillStyle = theme.accent;
    ctx.font = '700 26px "Geist", -apple-system, sans-serif';
    ctx.fillText(opts.archetypeTitle, pad, 146);

    // IDE icons strip
    const archW = ctx.measureText(opts.archetypeTitle).width;
    opts.stats.agents.slice(0, 4).forEach((ag, idx) => {
      drawAgentIconOnCanvas(
        ctx,
        ag.agent,
        pad + archW + 30 + idx * 38,
        137,
        22,
        theme.ink,
        theme.surfaceTint
      );
    });

    ctx.fillStyle = theme.ink;
    ctx.font = '800 112px "Geist", -apple-system, sans-serif';
    ctx.fillText(formatCompactTokens(opts.stats.totalTokens), pad, 258);

    ctx.fillStyle = theme.accent;
    ctx.fillRect(pad, 282, 4, 54);
    ctx.fillStyle = theme.mutedInk;
    ctx.font = '500 20px "Geist", -apple-system, sans-serif';
    drawWrappedPosterQuote(ctx, quoteLine, pad + 18, 304, 632, 28, 2);

    const metrics = [
      { label: 'DAYS', val: `${opts.activeDays}` },
      { label: 'STREAK', val: `${opts.stats.longestStreakDays}d` },
      { label: 'CACHE', val: formatPercent(opts.cacheHitRatePct) },
      { label: 'EST. LOC', val: estLoc },
    ];
    metrics.forEach((m, idx) => {
      const mx = pad + idx * 165;
      ctx.fillStyle = theme.mutedInk;
      ctx.font = '600 13px "Geist Mono", monospace';
      ctx.fillText(m.label, mx, 434);
      ctx.fillStyle = theme.ink;
      ctx.font = '700 28px "Geist Mono", monospace';
      ctx.fillText(m.val, mx, 472);
    });

    drawRadialSculpture(W - 235, H / 2 + 10, 1.04);

    ctx.fillStyle = theme.mutedInk;
    ctx.font = '500 16px "Geist Mono", monospace';
    ctx.fillText(`${displayName}  ·  npx -y github:abdullahsajid0/AgentWrapped`, pad, H - pad + 4);
  } else {
    const isTikTok = opts.format === 'tiktok';

    // Top masthead + Grade badge + handle
    ctx.fillStyle = theme.ink;
    ctx.font = '800 32px "Geist", -apple-system, sans-serif';
    ctx.fillText(masthead, pad, pad + 34);

    const mastW = ctx.measureText(masthead).width;
    ctx.fillStyle = theme.surfaceTint;
    drawRoundedRectFill(ctx, pad + mastW + 20, pad + 4, 152, 38, 10);
    ctx.fillStyle = theme.accent;
    ctx.font = '700 19px "Geist Mono", monospace';
    ctx.fillText(gradeBadge, pad + mastW + 38, pad + 30);

    ctx.fillStyle = theme.mutedInk;
    ctx.textAlign = 'right';
    ctx.font = '600 22px "Geist Mono", monospace';
    ctx.fillText(handleText || 'ON-DEVICE', W - pad, pad + 32);
    ctx.textAlign = 'left';

    // Archetype + IDE icon badges
    ctx.fillStyle = theme.accent;
    ctx.font = '700 34px "Geist", -apple-system, sans-serif';
    ctx.fillText(opts.archetypeTitle, pad, isTikTok ? 210 : 182);

    const usedAgents = opts.stats.agents.slice(0, 4);
    usedAgents.forEach((ag, idx) => {
      const iconX = W - pad - (usedAgents.length - 1 - idx) * 54 - 16;
      drawAgentIconOnCanvas(
        ctx,
        ag.agent,
        iconX,
        isTikTok ? 198 : 170,
        30,
        theme.ink,
        theme.surfaceTint
      );
    });

    // Hero token figure
    ctx.fillStyle = theme.ink;
    ctx.font = `800 ${isTikTok ? 156 : 136}px "Geist", -apple-system, sans-serif`;
    ctx.fillText(formatCompactTokens(opts.stats.totalTokens), pad, isTikTok ? 366 : 312);

    // Usage-derived summary with left accent bar (matches SocialPosterCard)
    const quoteBoxY = isTikTok ? 404 : 344;
    const quoteBoxH = isTikTok ? 96 : 84;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(pad, quoteBoxY + 6, 5, quoteBoxH - 12);
    ctx.fillStyle = theme.mutedInk;
    ctx.font = `500 ${isTikTok ? 26 : 23}px "Geist", -apple-system, sans-serif`;
    drawWrappedPosterQuote(
      ctx,
      quoteLine,
      pad + 22,
      quoteBoxY + (isTikTok ? 36 : 32),
      W - pad * 2 - 26,
      isTikTok ? 36 : 32,
      2
    );

    // Center Generative Sculpture
    drawRadialSculpture(W / 2, isTikTok ? 900 : 700, isTikTok ? 1.8 : 1.32);

    // Top 3 agents stack with icons
    const listStartY = isTikTok ? 1315 : 975;
    ctx.fillStyle = theme.mutedInk;
    ctx.font = '600 19px "Geist Mono", monospace';
    ctx.fillText('TOP IDES & AGENTS', pad, listStartY);

    opts.stats.agents.slice(0, 3).forEach((agent, idx) => {
      const y = listStartY + 56 + idx * (isTikTok ? 68 : 54);
      drawAgentIconOnCanvas(ctx, agent.agent, pad + 18, y - 10, 26, theme.accent, theme.surfaceTint);
      ctx.fillStyle = theme.ink;
      ctx.font = '600 30px "Geist", -apple-system, sans-serif';
      ctx.fillText(agent.label, pad + 52, y);
      ctx.textAlign = 'right';
      ctx.font = '700 28px "Geist Mono", monospace';
      ctx.fillText(formatPercent(agent.sharePct), W - pad, y);
      ctx.textAlign = 'left';
    });

    // Bottom 4-col KPI strip
    const kpiY = isTikTok ? 1630 : 1185;
    const kpis = [
      { label: 'DAYS', value: `${opts.activeDays}` },
      { label: 'STREAK', value: `${opts.stats.longestStreakDays}d` },
      { label: 'CACHE', value: formatPercent(opts.cacheHitRatePct) },
      { label: 'EST. LOC', value: estLoc },
    ];
    const colW = (W - pad * 2) / 4;
    kpis.forEach((k, idx) => {
      const kx = pad + idx * colW;
      ctx.fillStyle = theme.mutedInk;
      ctx.font = '600 16px "Geist Mono", monospace';
      ctx.fillText(k.label, kx, kpiY);
      ctx.fillStyle = theme.ink;
      ctx.font = '700 34px "Geist Mono", monospace';
      ctx.fillText(k.value, kx, kpiY + 44);
    });

    // Footer CTA
    ctx.fillStyle = theme.mutedInk;
    ctx.font = '600 20px "Geist Mono", monospace';
    ctx.fillText(displayName, pad, H - pad + 4);
    ctx.textAlign = 'right';
    ctx.fillText('npx -y github:abdullahsajid0/AgentWrapped', W - pad, H - pad + 4);
    ctx.textAlign = 'left';
  }

  if (layout.framed) {
    ctx.restore();
  }

  return canvas;
}

/**
 * Renders a crisp high-resolution editorial print PNG poster tailored to
 * TikTok (1080×1920), LinkedIn (1080×1350), or X (1200×630) directly in-browser.
 */
export function renderSocialPosterDataUrl(opts: SocialPosterRenderOptions): string {
  const canvas = renderSocialPosterCanvas(opts, { framed: false });
  return canvas.toDataURL('image/png');
}

/**
 * Exports a 1-page PDF matching the exact gallery-framed SocialPosterCard on screen.
 */
export function exportSinglePosterPdf(opts: SocialPosterRenderOptions): {
  filename: string;
  byteLength: number;
} {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[1];
  const canvas = renderSocialPosterCanvas(opts, { framed: true });
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBytes = buildMultiPagePdf([
    {
      jpegBytes: dataUrlToUint8Array(jpegDataUrl),
      widthPx: spec.width,
      heightPx: spec.height,
    },
  ]);

  const handleSlug =
    (opts.profile.handle || '2026').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || '2026';
  const filename = `agentwrapped-2026-${handleSlug}-${spec.filenameTag}-card.pdf`;
  const pdfCopy = new Uint8Array(pdfBytes.byteLength);
  pdfCopy.set(pdfBytes);
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, byteLength: pdfBytes.byteLength };
}
