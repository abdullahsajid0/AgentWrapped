import type { AggregatedStats, HolderProfile } from '../../../core/models/domain';
import type { IntegrityReport } from '../../../core/telemetry';
import { cleanModelDisplayName } from '../../../core/telemetry';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatPercent,
} from '../../../core/utils/formatters';
import {
  PRINT_EDITIONS,
  SOCIAL_FORMATS,
  type PrintEditionId,
  type SocialFormat,
} from '../models/types';
import { buildMultiPagePdf, dataUrlToUint8Array } from './pdfBuilder';
import { buildZipArchive } from './zipBuilder';
import { drawAgentIconOnCanvas } from './agentCanvasIcons';
import { buildWrappedInsights, type WrappedInsights } from './insightGenerator';

export interface StorySlideMeta {
  readonly index: number;
  readonly slug: string;
  readonly numberLabel: string;
  readonly title: string;
  readonly variant: 'primary' | 'paper';
}

export const STORY_DECK_SLIDES: readonly StorySlideMeta[] = [
  { index: 0, slug: '01-scale', numberLabel: '01 / 08', title: '2026 Scale', variant: 'primary' },
  { index: 1, slug: '02-agents', numberLabel: '02 / 08', title: 'IDE & Agent Stack', variant: 'paper' },
  { index: 2, slug: '03-consistency', numberLabel: '03 / 08', title: '365-Day Heatmap', variant: 'primary' },
  { index: 3, slug: '04-rhythm', numberLabel: '04 / 08', title: 'Coding Rhythm', variant: 'paper' },
  { index: 4, slug: '05-models', numberLabel: '05 / 08', title: 'Top Models', variant: 'primary' },
  { index: 5, slug: '06-tools', numberLabel: '06 / 08', title: 'Tool DNA & Cache', variant: 'paper' },
  { index: 6, slug: '07-archetype', numberLabel: '07 / 08', title: 'Grade & Archetype', variant: 'primary' },
  { index: 7, slug: '08-summary', numberLabel: '08 / 08', title: '2026 Summary', variant: 'paper' },
] as const;

export interface StoryDeckRenderOptions {
  format: SocialFormat;
  edition?: PrintEditionId;
  profile: HolderProfile;
  stats: AggregatedStats;
  integrity: IntegrityReport;
  hideCosts?: boolean;
  insights?: WrappedInsights;
  activeLine?: string;
  /** Frames each slide as a rounded card on a gallery page margin for PDF export */
  framed?: boolean;
}

interface SlidePalette {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accentAlt: string;
  surfaceTint: string;
  border: string;
  isDark: boolean;
}

/**
 * Derives a cohesive 8-slide palette directly from the user's chosen Print Edition
 * so the Carousel matches the Single Poster Card like a unified archival print series.
 */
export function resolveSlidePalette(
  editionId: PrintEditionId,
  variant: 'primary' | 'paper'
): SlidePalette {
  const ed = PRINT_EDITIONS[editionId] ?? PRINT_EDITIONS.cobalt;

  if (variant === 'primary') {
    const isDark = editionId === 'cobalt' || editionId === 'forest';
    return {
      bg: ed.bg,
      ink: ed.ink,
      muted: ed.mutedInk,
      accent: ed.accent,
      accentAlt: ed.accentAlt,
      surfaceTint: ed.surfaceTint,
      border: ed.border,
      isDark,
    };
  }

  // Companion gallery paper plate paired with the selected Print Edition
  if (editionId === 'ivory') {
    return {
      bg: '#171614',
      ink: '#F7F5F0',
      muted: 'rgba(247,245,240,0.7)',
      accent: '#FFD147',
      accentAlt: '#E03E26',
      surfaceTint: 'rgba(247,245,240,0.09)',
      border: 'rgba(247,245,240,0.18)',
      isDark: true,
    };
  }

  const companionAccent =
    editionId === 'cobalt'
      ? '#1841C4'
      : editionId === 'forest'
      ? '#124734'
      : '#D9381E';

  return {
    bg: '#FAF8F4',
    ink: '#171614',
    muted: '#635E57',
    accent: companionAccent,
    accentAlt: ed.accentAlt,
    surfaceTint: '#EFECE5',
    border: '#DFDBD2',
    isDark: false,
  };
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number {
  const words = text.split(/\s+/);
  let line = '';
  let drawnLines = 0;
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      drawnLines += 1;
      if (drawnLines >= maxLines) {
        ctx.fillText(`${line}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      curY += lineHeight;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawRoundedBar(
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

function drawRadialSignature(
  ctx: CanvasRenderingContext2D,
  stats: AggregatedStats,
  cx: number,
  cy: number,
  scale: number,
  palette: SlidePalette
) {
  const maxHour = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));

  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.globalAlpha = 0.16;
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
  stats.hourly.forEach((h, i) => {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const r = (92 + (h.totalTokens / maxHour) * 74) * scale;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = palette.accent;
  ctx.globalAlpha = 0.24;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3 * scale;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  stats.monthly.forEach((m, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2 + Math.PI / 12;
    const r = (66 + (m.totalTokens / maxMonth) * 52) * scale;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = palette.ink;
  ctx.globalAlpha = 0.12;
  ctx.fill();
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2 * scale;
  ctx.stroke();
  ctx.restore();

  stats.hourly.forEach((h, i) => {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const ratio = h.totalTokens / maxHour;
    const r1 = 56 * scale;
    const r2 = (64 + ratio * 104) * scale;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.strokeStyle = h.hour === stats.peakHour ? palette.ink : palette.accent;
    ctx.globalAlpha = h.hour === stats.peakHour ? 1 : 0.35 + ratio * 0.6;
    ctx.lineWidth = (h.hour === stats.peakHour ? 4 : 2) * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  });

  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 44 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.round(13 * scale)}px "Geist Mono", monospace`;
  ctx.fillText('PEAK', cx, cy - 6 * scale);
  ctx.fillStyle = palette.ink;
  ctx.font = `700 ${Math.round(16 * scale)}px "Geist Mono", monospace`;
  ctx.fillText(stats.peakHourLabel, cx, cy + 16 * scale);
  ctx.textAlign = 'left';
}

/**
 * Renders one of the 8 editorial Wrapped Story slides onto a high-res canvas
 * matching the user's selected Print Edition, poster font, IDE icons, Builder Grade, and custom/meme line.
 */
export function renderStorySlideCanvas(
  slideIndex: number,
  opts: StoryDeckRenderOptions
): HTMLCanvasElement {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[1];
  const slide = STORY_DECK_SLIDES[slideIndex] ?? STORY_DECK_SLIDES[0];
  const editionId: PrintEditionId = opts.edition ?? 'cobalt';
  const palette = resolveSlidePalette(editionId, slide.variant);
  const insights =
    opts.insights ?? buildWrappedInsights(opts.stats, opts.integrity, Boolean(opts.hideCosts));
  const activeQuote = opts.activeLine?.trim() || insights.usageSummaryLine || insights.memeLines[0];

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const W = spec.width;
  const H = spec.height;
  const isWide = opts.format === 'x';
  const isTall = opts.format === 'tiktok';
  const pad = isWide ? 54 : 72;
  const innerW = W - pad * 2;

  const displayName = opts.profile.fullName.trim() || 'Your 2026 Wrapped';
  const handle = opts.profile.handle.trim()
    ? `@${opts.profile.handle.replace(/^@/, '')}`
    : 'ON-DEVICE';

  // Gallery framing for PDF export so slides appear as exact rounded cards, not edge-to-edge full-screen
  if (opts.framed) {
    ctx.fillStyle = '#F3F3F1';
    ctx.fillRect(0, 0, W, H);
    const margin = isWide ? 36 : 56;
    const cardW = W - margin * 2;
    const cardH = H - margin * 2;
    const radius = isWide ? 24 : 32;

    const traceCard = () => {
      ctx.beginPath();
      ctx.moveTo(margin + radius, margin);
      ctx.arcTo(margin + cardW, margin, margin + cardW, margin + cardH, radius);
      ctx.arcTo(margin + cardW, margin + cardH, margin, margin + cardH, radius);
      ctx.arcTo(margin, margin + cardH, margin, margin, radius);
      ctx.arcTo(margin, margin, margin + cardW, margin, radius);
      ctx.closePath();
    };

    ctx.save();
    ctx.shadowColor = 'rgba(17, 17, 17, 0.16)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    traceCard();
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceCard();
    ctx.clip();
    ctx.translate(margin, margin);
    ctx.scale(cardW / W, cardH / H);
  }

  // Background fill & editorial registration border
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad / 2, pad / 2, W - pad, H - pad);

  // Unified masthead folio row (identical aesthetic to Single Card)
  ctx.fillStyle = palette.ink;
  ctx.font = `800 ${isWide ? 22 : 30}px "Geist", -apple-system, sans-serif`;
  ctx.fillText(insights.editionMasthead, pad, pad + (isWide ? 22 : 32));

  const mastW = ctx.measureText(insights.editionMasthead).width;
  const badgeW = isWide ? 116 : 148;
  const badgeH = isWide ? 28 : 36;
  ctx.fillStyle = palette.surfaceTint;
  drawRoundedBar(ctx, pad + mastW + 16, pad + (isWide ? 1 : 4), badgeW, badgeH, 9);
  ctx.fillStyle = palette.accent;
  ctx.font = `700 ${isWide ? 13 : 18}px "Geist Mono", monospace`;
  ctx.fillText(
    `GRADE ${insights.builderGrade}`,
    pad + mastW + (isWide ? 28 : 34),
    pad + (isWide ? 20 : 28)
  );

  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'right';
  ctx.font = `600 ${isWide ? 15 : 21}px "Geist Mono", monospace`;
  ctx.fillText(`${slide.numberLabel}  ·  ${handle}`, W - pad, pad + (isWide ? 20 : 30));
  ctx.textAlign = 'left';

  // Footer strip
  const footerY = H - pad + (isWide ? 4 : 6);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - (isWide ? 28 : 40));
  ctx.lineTo(W - pad, footerY - (isWide ? 28 : 40));
  ctx.stroke();

  ctx.fillStyle = palette.muted;
  ctx.font = `600 ${isWide ? 14 : 19}px "Geist Mono", monospace`;
  ctx.fillText('npx -y github:abdullahsajid0/AgentWrapped', pad, footerY);
  ctx.textAlign = 'right';
  ctx.fillText(
    slideIndex < 7 ? 'SWIPE NEXT →' : 'github.com/abdullahsajid0/AgentWrapped',
    W - pad,
    footerY
  );
  ctx.textAlign = 'left';

  const drawTitle = (kicker: string, heading: string, topY: number) => {
    ctx.fillStyle = palette.accent;
    ctx.font = `700 ${isWide ? 15 : 21}px "Geist Mono", monospace`;
    ctx.fillText(kicker.toUpperCase(), pad, topY);
    ctx.fillStyle = palette.ink;
    ctx.font = `800 ${isWide ? 44 : isTall ? 66 : 56}px "Geist", -apple-system, sans-serif`;
    ctx.fillText(heading, pad, topY + (isWide ? 52 : 72));
  };

  const titleTop = isWide ? 124 : isTall ? 196 : 172;

  switch (slideIndex) {
    case 0: {
      // SLIDE 01: SCALE + IDE ICONS + MEME/CUSTOM PULL-QUOTE + MONTHLY VELOCITY
      ctx.fillStyle = palette.accent;
      ctx.font = `700 ${isWide ? 15 : 21}px "Geist Mono", monospace`;
      ctx.fillText('CHAPTER 01 · TOTAL VOLUME', pad, titleTop);

      // IDE icon cluster on top-right
      const topAgents = opts.stats.agents.slice(0, 4);
      topAgents.forEach((ag, idx) => {
        const iconX = W - pad - (topAgents.length - 1 - idx) * (isWide ? 42 : 54) - 16;
        drawAgentIconOnCanvas(
          ctx,
          ag.agent,
          iconX,
          titleTop - 6,
          isWide ? 24 : 30,
          palette.ink,
          palette.surfaceTint
        );
      });

      ctx.fillStyle = palette.ink;
      ctx.font = `800 ${isWide ? 108 : isTall ? 164 : 144}px "Geist", -apple-system, sans-serif`;
      ctx.fillText(
        formatCompactTokens(opts.stats.totalTokens),
        pad,
        titleTop + (isWide ? 108 : isTall ? 156 : 136)
      );

      // Usage-derived summary line with left accent bar (matches SocialPosterCard)
      const qY = titleTop + (isWide ? 124 : isTall ? 186 : 160);
      const qH = isWide ? 56 : isTall ? 96 : 84;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(pad, qY + 6, 5, qH - 12);
      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${isWide ? 19 : isTall ? 27 : 23}px "Geist", -apple-system, sans-serif`;
      drawWrappedText(
        ctx,
        activeQuote,
        pad + 22,
        qY + (isWide ? 32 : isTall ? 38 : 34),
        innerW - 26,
        isWide ? 26 : 34,
        2
      );

      // Monthly bar chart
      const chartY = isWide ? 334 : isTall ? 680 : 510;
      const chartH = isWide ? 128 : isTall ? 420 : 295;
      const maxM = Math.max(1, ...opts.stats.monthly.map((m) => m.totalTokens));
      const gap = isWide ? 12 : 14;
      const barW = (innerW - gap * 11) / 12;

      opts.stats.monthly.forEach((m, idx) => {
        const bx = pad + idx * (barW + gap);
        const bh = Math.max(14, (m.totalTokens / maxM) * chartH);
        const by = chartY + chartH - bh;
        const isPeak = opts.stats.busiestMonth?.label === m.label;
        ctx.fillStyle = isPeak ? palette.accent : palette.ink;
        ctx.globalAlpha = isPeak ? 1 : 0.24 + (m.totalTokens / maxM) * 0.55;
        drawRoundedBar(ctx, bx, by, barW, bh, 8);
        ctx.globalAlpha = 1;

        ctx.fillStyle = palette.muted;
        ctx.textAlign = 'center';
        ctx.font = `600 ${isWide ? 12 : 16}px "Geist Mono", monospace`;
        ctx.fillText(m.label.slice(0, 1), bx + barW / 2, chartY + chartH + (isWide ? 22 : 32));
        ctx.textAlign = 'left';
      });

      // KPI Strip including EST. LOC
      const kpiY = isWide ? 514 : isTall ? 1330 : 965;
      const kpis = [
        { label: 'ACTIVE DAYS', value: `${opts.integrity.deduplicatedActiveDays}/365` },
        { label: 'EST. LOC', value: formatCompactTokens(insights.estimatedLinesOfCode) },
        { label: 'PEAK MONTH', value: opts.stats.busiestMonth?.label ?? '—' },
      ];
      kpis.forEach((k, i) => {
        const kx = pad + i * (innerW / 3);
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${isWide ? 13 : 18}px "Geist Mono", monospace`;
        ctx.fillText(k.label, kx, kpiY);
        ctx.fillStyle = palette.ink;
        ctx.font = `800 ${isWide ? 32 : 46}px "Geist", -apple-system, sans-serif`;
        ctx.fillText(k.value, kx, kpiY + (isWide ? 38 : 54));
      });
      break;
    }

    case 1: {
      // SLIDE 02: IDE & AGENT STACK WITH VECTOR ICONS
      drawTitle('Chapter 02 · Your IDEs & Agents', 'Your Agent Stack', titleTop);

      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${isWide ? 19 : 26}px "Geist", -apple-system, sans-serif`;
      drawWrappedText(
        ctx,
        insights.stackSentence,
        pad,
        titleTop + (isWide ? 90 : 122),
        innerW,
        isWide ? 26 : 34,
        2
      );

      const agents = opts.stats.agents.slice(0, isWide ? 4 : 5);
      const startY = isWide ? 265 : isTall ? 460 : 370;
      const rowStep = isWide ? 68 : isTall ? 200 : 140;
      const barH = isWide ? 15 : 24;

      agents.forEach((agent, idx) => {
        const y = startY + idx * rowStep;
        drawAgentIconOnCanvas(
          ctx,
          agent.agent,
          pad + (isWide ? 16 : 22),
          y - (isWide ? 8 : 11),
          isWide ? 26 : 34,
          idx === 0 ? palette.accent : palette.ink,
          palette.surfaceTint
        );

        ctx.fillStyle = palette.ink;
        ctx.font = `700 ${isWide ? 22 : 34}px "Geist", -apple-system, sans-serif`;
        ctx.fillText(agent.label, pad + (isWide ? 48 : 66), y);

        ctx.textAlign = 'right';
        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        ctx.font = `700 ${isWide ? 21 : 32}px "Geist Mono", monospace`;
        ctx.fillText(
          `${formatPercent(agent.sharePct)}  (${formatCompactTokens(agent.totalTokens)})`,
          W - pad,
          y
        );
        ctx.textAlign = 'left';

        const trackY = y + (isWide ? 15 : 24);
        ctx.fillStyle = palette.surfaceTint;
        drawRoundedBar(ctx, pad, trackY, innerW, barH, barH / 2);

        const fillW = Math.max(barH, (agent.sharePct / 100) * innerW);
        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        ctx.globalAlpha = idx === 0 ? 1 : 0.72;
        drawRoundedBar(ctx, pad, trackY, fillW, barH, barH / 2);
        ctx.globalAlpha = 1;
      });
      break;
    }

    case 2: {
      // SLIDE 03: 365-DAY ACTIVITY HEATMAP
      drawTitle(
        'Chapter 03 · Consistency',
        `${opts.integrity.deduplicatedActiveDays} Active Days`,
        titleTop
      );

      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${isWide ? 20 : 27}px "Geist", -apple-system, sans-serif`;
      ctx.fillText(
        `Longest streak: ${opts.stats.longestStreakDays} consecutive days · ${insights.weekendSharePct}% weekend shipping`,
        pad,
        titleTop + (isWide ? 94 : 124)
      );

      const gridY = isWide ? 266 : isTall ? 560 : 445;
      const cols = 52;
      const rows = 7;
      const cellGap = isWide ? 4 : 5;
      const cellSize = Math.floor((innerW - cellGap * (cols - 1)) / cols);
      const gridW = cols * cellSize + (cols - 1) * cellGap;
      const startX = pad + Math.floor((innerW - gridW) / 2);

      const yearStart = Date.UTC(2026, 0, 1);
      const maxDay = Math.max(
        1,
        ...Object.values(opts.stats.dailyMap).map((d) => d.totalTokens)
      );

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const dayIdx = c * 7 + r;
          const d = new Date(yearStart + dayIdx * 86_400_000);
          const iso = d.toISOString().slice(0, 10);
          const cellData = opts.stats.dailyMap[iso];
          const ratio = cellData ? cellData.totalTokens / maxDay : 0;

          if (ratio === 0) {
            ctx.fillStyle = palette.surfaceTint;
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = ratio > 0.65 ? palette.accent : palette.ink;
            ctx.globalAlpha = ratio > 0.65 ? 1 : 0.25 + ratio * 0.65;
          }

          const cx = startX + c * (cellSize + cellGap);
          const cy = gridY + r * (cellSize + cellGap);
          drawRoundedBar(ctx, cx, cy, cellSize, cellSize, 3);
        }
      }
      ctx.globalAlpha = 1;

      const statY = isWide ? 470 : isTall ? 1150 : 880;
      const items = [
        { label: 'PEAK STREAK', value: `${opts.stats.longestStreakDays} days` },
        {
          label: 'WEEKEND SHARE',
          value: `${insights.weekendSharePct}%`,
        },
        {
          label: 'AVG / ACTIVE DAY',
          value: formatCompactTokens(
            Math.round(opts.stats.totalTokens / Math.max(1, opts.integrity.deduplicatedActiveDays))
          ),
        },
      ];
      items.forEach((it, idx) => {
        const ix = pad + idx * (innerW / 3);
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${isWide ? 13 : 18}px "Geist Mono", monospace`;
        ctx.fillText(it.label, ix, statY);
        ctx.fillStyle = palette.ink;
        ctx.font = `800 ${isWide ? 32 : 46}px "Geist", -apple-system, sans-serif`;
        ctx.fillText(it.value, ix, statY + (isWide ? 40 : 54));
      });
      break;
    }

    case 3: {
      // SLIDE 04: CIRCADIAN RHYTHM
      drawTitle(
        `Chapter 04 · ${insights.peakRhythmTag}`,
        `Peak at ${opts.stats.peakHourLabel}`,
        titleTop
      );

      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${isWide ? 20 : 27}px "Geist", -apple-system, sans-serif`;
      drawWrappedText(
        ctx,
        insights.cadenceSentence,
        pad,
        titleTop + (isWide ? 94 : 124),
        innerW,
        isWide ? 28 : 36,
        2
      );

      const chartY = isWide ? 276 : isTall ? 580 : 455;
      const chartH = isWide ? 204 : isTall ? 700 : 485;
      const maxH = Math.max(1, ...opts.stats.hourly.map((h) => h.totalTokens));
      const gap = isWide ? 7 : 9;
      const barW = (innerW - gap * 23) / 24;

      opts.stats.hourly.forEach((h, idx) => {
        const bx = pad + idx * (barW + gap);
        const ratio = h.totalTokens / maxH;
        const bh = Math.max(12, ratio * chartH);
        const by = chartY + chartH - bh;
        const peak = h.hour === opts.stats.peakHour;
        ctx.fillStyle = peak ? palette.accent : palette.ink;
        ctx.globalAlpha = peak ? 1 : 0.2 + ratio * 0.6;
        drawRoundedBar(ctx, bx, by, barW, bh, 6);
        ctx.globalAlpha = 1;

        if (idx % 6 === 0 || idx === 23) {
          ctx.fillStyle = palette.ink;
          ctx.textAlign = 'center';
          ctx.font = `600 ${isWide ? 12 : 16}px "Geist Mono", monospace`;
          ctx.fillText(
            `${String(h.hour).padStart(2, '0')}h`,
            bx + barW / 2,
            chartY + chartH + (isWide ? 26 : 36)
          );
          ctx.textAlign = 'left';
        }
      });
      break;
    }

    case 4: {
      // SLIDE 05: TOP MODELS
      drawTitle('Chapter 05 · Model Lineup', 'Most Used Models', titleTop);

      const models = opts.stats.models.slice(0, isWide ? 4 : 5);
      const maxModelTokens = Math.max(1, models[0]?.totalTokens ?? 1);
      const startY = isWide ? 242 : isTall ? 430 : 340;
      const rowStep = isWide ? 74 : isTall ? 210 : 148;
      const barH = isWide ? 16 : 24;

      models.forEach((m, idx) => {
        const y = startY + idx * rowStep;
        const label = cleanModelDisplayName(m.model);
        ctx.fillStyle = palette.ink;
        ctx.font = `700 ${isWide ? 22 : 34}px "Geist", -apple-system, sans-serif`;
        ctx.fillText(`0${idx + 1}  ${label}`, pad, y);

        ctx.textAlign = 'right';
        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        ctx.font = `700 ${isWide ? 22 : 32}px "Geist Mono", monospace`;
        ctx.fillText(formatCompactTokens(m.totalTokens), W - pad, y);
        ctx.textAlign = 'left';

        const trackY = y + (isWide ? 16 : 24);
        ctx.fillStyle = palette.surfaceTint;
        drawRoundedBar(ctx, pad, trackY, innerW, barH, barH / 2);

        const fillW = Math.max(barH, (m.totalTokens / maxModelTokens) * innerW);
        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        ctx.globalAlpha = idx === 0 ? 1 : 0.72;
        drawRoundedBar(ctx, pad, trackY, fillW, barH, barH / 2);
        ctx.globalAlpha = 1;
      });
      break;
    }

    case 5: {
      // SLIDE 06: TOOL DNA & CACHE EFFICIENCY
      drawTitle('Chapter 06 · Tool DNA', 'How Your Agents Worked', titleTop);

      const tools = opts.integrity.toolDna.slice(0, isWide ? 4 : 5);
      const maxTool = Math.max(1, tools[0]?.count ?? 1);
      const startY = isWide ? 240 : isTall ? 425 : 335;
      const rowStep = isWide ? 58 : isTall ? 156 : 112;

      tools.forEach((tool, idx) => {
        const y = startY + idx * rowStep;
        ctx.fillStyle = palette.ink;
        ctx.font = `700 ${isWide ? 21 : 32}px "Geist Mono", monospace`;
        ctx.fillText(tool.name, pad, y);

        ctx.textAlign = 'right';
        ctx.fillStyle = palette.accent;
        ctx.font = `700 ${isWide ? 21 : 30}px "Geist Mono", monospace`;
        ctx.fillText(`${formatExactNumber(tool.count)} calls`, W - pad, y);
        ctx.textAlign = 'left';

        const trackY = y + (isWide ? 14 : 20);
        const barH = isWide ? 13 : 20;
        ctx.fillStyle = palette.surfaceTint;
        drawRoundedBar(ctx, pad, trackY, innerW, barH, barH / 2);

        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        drawRoundedBar(
          ctx,
          pad,
          trackY,
          Math.max(barH, (tool.count / maxTool) * innerW),
          barH,
          barH / 2
        );
      });

      const boxY = isWide ? 482 : isTall ? 1340 : 960;
      ctx.fillStyle = palette.muted;
      ctx.font = `600 ${isWide ? 13 : 18}px "Geist Mono", monospace`;
      ctx.fillText('PROMPT CACHE EFFICIENCY', pad, boxY);
      ctx.fillStyle = palette.ink;
      ctx.font = `800 ${isWide ? 34 : 52}px "Geist", -apple-system, sans-serif`;
      ctx.fillText(
        `${formatPercent(opts.integrity.cleanCacheHitRatePct)} cache hit rate`,
        pad,
        boxY + (isWide ? 38 : 58)
      );
      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${isWide ? 17 : 24}px "Geist", -apple-system, sans-serif`;
      ctx.fillText(insights.efficiencySentence, pad, boxY + (isWide ? 66 : 98));
      break;
    }

    case 6: {
      // SLIDE 07: BUILDER GRADE, ARCHETYPE, IDE ICONS & RADIAL SCULPTURE
      if (isWide) {
        ctx.fillStyle = palette.accent;
        ctx.font = '700 16px "Geist Mono", monospace';
        ctx.fillText(`CHAPTER 07 · ${insights.gradeSummary.toUpperCase()}`, pad, 140);

        ctx.fillStyle = palette.ink;
        ctx.font = '800 50px "Geist", -apple-system, sans-serif';
        const afterTitle = drawWrappedText(
          ctx,
          opts.integrity.archetype.title,
          pad,
          202,
          620,
          56,
          2
        );

        ctx.fillStyle = palette.ink;
        ctx.font = '500 22px "Geist", -apple-system, sans-serif';
        drawWrappedText(ctx, `“${activeQuote}”`, pad, afterTitle + 18, 600, 30, 3);

        // IDE icon strip
        opts.stats.agents.slice(0, 5).forEach((ag, idx) => {
          drawAgentIconOnCanvas(
            ctx,
            ag.agent,
            pad + 20 + idx * 52,
            458,
            28,
            palette.ink,
            palette.surfaceTint
          );
        });

        drawRadialSignature(ctx, opts.stats, W - 245, H / 2 + 12, 1.05, palette);
      } else {
        ctx.fillStyle = palette.accent;
        ctx.font = '700 22px "Geist Mono", monospace';
        ctx.fillText(`CHAPTER 07 · ${insights.gradeSummary.toUpperCase()}`, pad, titleTop);

        ctx.fillStyle = palette.ink;
        ctx.font = `800 ${isTall ? 72 : 62}px "Geist", -apple-system, sans-serif`;
        const afterTitle = drawWrappedText(
          ctx,
          opts.integrity.archetype.title,
          pad,
          titleTop + (isTall ? 82 : 72),
          innerW,
          isTall ? 78 : 66,
          2
        );

        // Quote box
        const qBoxY = afterTitle + 14;
        ctx.fillStyle = palette.surfaceTint;
        drawRoundedBar(ctx, pad, qBoxY, innerW, isTall ? 114 : 94, 16);
        ctx.fillStyle = palette.ink;
        ctx.font = `500 ${isTall ? 28 : 24}px "Geist", -apple-system, sans-serif`;
        drawWrappedText(
          ctx,
          `“${activeQuote}”`,
          pad + 26,
          qBoxY + (isTall ? 44 : 38),
          innerW - 52,
          isTall ? 36 : 32,
          2
        );

        // IDE icons row
        const iconRowY = qBoxY + (isTall ? 168 : 138);
        opts.stats.agents.slice(0, 5).forEach((ag, idx) => {
          drawAgentIconOnCanvas(
            ctx,
            ag.agent,
            pad + 24 + idx * 66,
            iconRowY,
            34,
            palette.ink,
            palette.surfaceTint
          );
        });

        drawRadialSignature(
          ctx,
          opts.stats,
          W / 2,
          isTall ? 1230 : 900,
          isTall ? 2.0 : 1.48,
          palette
        );
      }
      break;
    }

    default: {
      // SLIDE 08: FINAL SUMMARY RECEIPT, GRADE & CTA
      drawTitle(`Chapter 08 · ${insights.gradeSummary}`, displayName, titleTop);

      const leadAgent = opts.stats.agents[0];
      const leadModel = opts.stats.models[0];
      const summaryRows: Array<{ label: string; value: string }> = [
        { label: 'Total Tokens', value: formatCompactTokens(opts.stats.totalTokens) },
        { label: 'Estimated LOC', value: formatCompactTokens(insights.estimatedLinesOfCode) },
        { label: 'Active Days', value: `${opts.integrity.deduplicatedActiveDays} / 365` },
        { label: 'Peak Streak', value: `${opts.stats.longestStreakDays} days` },
        {
          label: 'Lead IDE / Agent',
          value: leadAgent ? `${leadAgent.label} (${formatPercent(leadAgent.sharePct)})` : '—',
        },
        {
          label: 'Top Model',
          value: leadModel ? cleanModelDisplayName(leadModel.model) : '—',
        },
        {
          label: 'Cache Efficiency',
          value: formatPercent(opts.integrity.cleanCacheHitRatePct),
        },
      ];

      if (!opts.hideCosts) {
        summaryRows.push({
          label: 'API-Equiv. Value',
          value: formatCurrencyUsd(opts.integrity.totalApiEquivalentUsd),
        });
      }

      const rowStartY = isWide ? 240 : isTall ? 410 : 330;
      const step = isWide ? 40 : isTall ? 116 : 84;

      summaryRows.forEach((row, idx) => {
        const y = rowStartY + idx * step;
        ctx.fillStyle = palette.muted;
        ctx.font = `500 ${isWide ? 18 : 26}px "Geist", -apple-system, sans-serif`;
        ctx.fillText(row.label, pad, y);

        ctx.textAlign = 'right';
        ctx.fillStyle = idx === 0 ? palette.accent : palette.ink;
        ctx.font = `700 ${isWide ? 20 : 28}px "Geist Mono", monospace`;
        ctx.fillText(row.value, W - pad, y);
        ctx.textAlign = 'left';

        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, y + (isWide ? 12 : 22));
        ctx.lineTo(W - pad, y + (isWide ? 12 : 22));
        ctx.stroke();
      });

      if (!isWide) {
        const ctaY = isTall ? 1490 : 1090;
        ctx.fillStyle = palette.isDark ? palette.accent : '#171614';
        drawRoundedBar(ctx, pad, ctaY, innerW, isTall ? 156 : 114, 20);
        ctx.fillStyle = palette.isDark ? '#171614' : '#F5B82E';
        ctx.font = `600 ${isTall ? 19 : 16}px "Geist Mono", monospace`;
        ctx.fillText('GENERATE YOUR OWN 2026 WRAPPED LOCALLY', pad + 32, ctaY + (isTall ? 54 : 42));
        ctx.fillStyle = palette.isDark ? '#171614' : '#FFFFFF';
        ctx.font = `700 ${isTall ? 36 : 28}px "Geist Mono", monospace`;
        ctx.fillText('npx -y github:abdullahsajid0/AgentWrapped', pad + 32, ctaY + (isTall ? 110 : 84));
      }
      break;
    }
  }

  if (opts.framed) {
    ctx.restore();
  }

  return canvas;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeHandleSlug(profile: HolderProfile): string {
  return (profile.handle || '2026').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || '2026';
}

export function exportStoryDeckPdf(opts: StoryDeckRenderOptions): {
  filename: string;
  pageCount: number;
  byteLength: number;
} {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[1];
  const pages = STORY_DECK_SLIDES.map((slide) => {
    const canvas = renderStorySlideCanvas(slide.index, { ...opts, framed: true });
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
    return {
      jpegBytes: dataUrlToUint8Array(jpegDataUrl),
      widthPx: spec.width,
      heightPx: spec.height,
    };
  });

  const pdfBytes = buildMultiPagePdf(pages);
  const filename = `agentwrapped-2026-${safeHandleSlug(opts.profile)}-${spec.filenameTag}-story.pdf`;
  const pdfCopy = new Uint8Array(pdfBytes.byteLength);
  pdfCopy.set(pdfBytes);
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  triggerBlobDownload(blob, filename);

  return {
    filename,
    pageCount: pages.length,
    byteLength: pdfBytes.byteLength,
  };
}

export function exportCarouselZipPack(opts: StoryDeckRenderOptions): {
  filename: string;
  slideCount: number;
  byteLength: number;
} {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[1];
  const entries = STORY_DECK_SLIDES.map((slide) => {
    const canvas = renderStorySlideCanvas(slide.index, opts);
    const pngDataUrl = canvas.toDataURL('image/png');
    return {
      name: `${slide.slug}-${spec.filenameTag}.png`,
      bytes: dataUrlToUint8Array(pngDataUrl),
    };
  });

  const zipBytes = buildZipArchive(entries);
  const filename = `agentwrapped-2026-${safeHandleSlug(opts.profile)}-${spec.filenameTag}-carousel.zip`;
  const zipCopy = new Uint8Array(zipBytes.byteLength);
  zipCopy.set(zipBytes);
  const blob = new Blob([zipCopy.buffer], { type: 'application/zip' });
  triggerBlobDownload(blob, filename);

  return {
    filename,
    slideCount: entries.length,
    byteLength: zipBytes.byteLength,
  };
}

export function exportSingleDeckSlidePng(
  slideIndex: number,
  opts: StoryDeckRenderOptions
): string {
  const spec = SOCIAL_FORMATS.find((f) => f.id === opts.format) ?? SOCIAL_FORMATS[1];
  const slide = STORY_DECK_SLIDES[slideIndex] ?? STORY_DECK_SLIDES[0];
  const canvas = renderStorySlideCanvas(slide.index, opts);
  const dataUrl = canvas.toDataURL('image/png');

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `agentwrapped-2026-${safeHandleSlug(opts.profile)}-${slide.slug}-${spec.filenameTag}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return a.download;
}
