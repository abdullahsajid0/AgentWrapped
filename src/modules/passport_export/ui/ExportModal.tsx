import { useState } from 'react';
import type { AggregatedStats, HolderProfile } from '../../../core/models/domain';
import { cleanModelDisplayName } from '../../../core/telemetry';
import { formatCompactTokens, formatPercent } from '../../../core/utils/formatters';
import { WRAPPED_AGENT_PALETTE } from '../../../core/ui/GenerativeSignature';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { Check, Download, X } from 'lucide-react';

interface ExportModalProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  onClose: () => void;
}

type PosterFormat = 'landscape' | 'story';

function drawWrappedPosterCanvas(
  profile: HolderProfile,
  stats: AggregatedStats,
  format: PosterFormat
): HTMLCanvasElement {
  const isStory = format === 'story';
  const width = isStory ? 1080 : 1200;
  const height = isStory ? 1920 : 630;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const leadAgent = stats.agents[0];
  const leadColor = leadAgent ? WRAPPED_AGENT_PALETTE[leadAgent.agent] : '#FF5526';
  const secondColor = stats.agents[1] ? WRAPPED_AGENT_PALETTE[stats.agents[1].agent] : '#3B82F6';

  // Deep studio obsidian canvas
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient radial glow anchored to generative sculpture
  const cx = isStory ? width * 0.5 : width * 0.77;
  const cy = isStory ? height * 0.43 : height * 0.52;
  const glowR = isStory ? 440 : 280;
  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, glowR);
  grad.addColorStop(0, `${leadColor}66`);
  grad.addColorStop(0.55, `${secondColor}26`);
  grad.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Generative 24-hour radial waveform rays
  const maxHour = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const innerR = isStory ? 95 : 58;
  const ampR = isStory ? 240 : 148;
  for (let i = 0; i < stats.hourly.length; i++) {
    const h = stats.hourly[i];
    const angle = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const ratio = h.totalTokens / maxHour;
    const r2 = innerR + 24 + ratio * ampR;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.strokeStyle = h.hour === stats.peakHour ? '#FAFAFA' : leadColor;
    ctx.globalAlpha = h.hour === stats.peakHour ? 1 : 0.28 + ratio * 0.68;
    ctx.lineWidth = h.hour === stats.peakHour ? (isStory ? 6 : 4) : (isStory ? 3 : 2);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Inner dark core + agent proportion ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 14, 0, Math.PI * 2);
  ctx.fillStyle = '#09090B';
  ctx.fill();

  let arcStart = -Math.PI / 2;
  for (const a of stats.agents.slice(0, 5)) {
    const sweep = Math.max(0.14, (a.sharePct / 100) * Math.PI * 2 - 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 6, arcStart, arcStart + sweep);
    ctx.strokeStyle = WRAPPED_AGENT_PALETTE[a.agent];
    ctx.lineWidth = isStory ? 10 : 7;
    ctx.lineCap = 'round';
    ctx.stroke();
    arcStart += sweep + 0.06;
  }

  // Typography
  const padX = isStory ? 88 : 76;
  ctx.fillStyle = '#A1A1AA';
  ctx.font = `600 ${isStory ? 24 : 16}px "JetBrains Mono", monospace`;
  ctx.fillText('AGENTWRAPPED · 2026', padX, isStory ? 110 : 82);
  ctx.textAlign = 'right';
  ctx.fillText(`@${profile.handle}`, width - padX, isStory ? 110 : 82);
  ctx.textAlign = 'left';

  if (isStory) {
    ctx.fillStyle = '#FAFAFA';
    ctx.font = '700 54px "Bricolage Grotesque", sans-serif';
    ctx.fillText(profile.fullName, padX, 200);

    ctx.fillStyle = '#FAFAFA';
    ctx.font = '800 154px "Bricolage Grotesque", sans-serif';
    ctx.fillText(formatCompactTokens(stats.totalTokens), padX, 1340);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 32px "DM Sans", sans-serif';
    ctx.fillText(
      `tokens across ${stats.activeDays} active days · ${stats.longestStreakDays}-day peak streak`,
      padX,
      1400
    );

    ctx.fillStyle = leadColor;
    ctx.font = '600 36px "Bricolage Grotesque", sans-serif';
    ctx.fillText(stats.archetype.title, padX, 1495);

    // Proportional agent bar
    const barW = width - padX * 2;
    let barX = padX;
    for (const a of stats.agents.slice(0, 5)) {
      const segW = Math.max(12, (a.sharePct / 100) * barW);
      ctx.fillStyle = WRAPPED_AGENT_PALETTE[a.agent];
      ctx.fillRect(barX, 1560, segW - 4, 18);
      barX += segW;
    }

    ctx.fillStyle = '#E4E4E7';
    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.fillText(
      `LEAD: ${leadAgent?.label ?? 'Multi-Agent'}   ·   CACHE: ${formatPercent(stats.cacheHitRatePct)}`,
      padX,
      1650
    );

    ctx.fillStyle = '#71717A';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(`github.com/${PROJECT_META.githubSlug}`, padX, height - 88);
  } else {
    ctx.fillStyle = '#E4E4E7';
    ctx.font = '600 28px "Bricolage Grotesque", sans-serif';
    ctx.fillText(profile.fullName, padX, 146);

    ctx.fillStyle = '#FAFAFA';
    ctx.font = '800 112px "Bricolage Grotesque", sans-serif';
    ctx.fillText(formatCompactTokens(stats.totalTokens), padX, 272);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText(
      `tokens · ${stats.activeDays} active days · ${stats.longestStreakDays}-day streak`,
      padX,
      314
    );

    ctx.fillStyle = leadColor;
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.fillText(stats.archetype.title, padX, 396);

    const topModel = stats.models[0] ? cleanModelDisplayName(stats.models[0].model) : 'Multi-Model';
    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillText(
      `LEAD ${leadAgent?.label ?? 'Agent'}  ·  TOP MODEL ${topModel}`,
      padX,
      446
    );
    ctx.fillStyle = '#10B981';
    ctx.fillText(`CACHE HIT ${formatPercent(stats.cacheHitRatePct)}  ·  PEAK ${stats.peakHourLabel}`, padX, 480);

    ctx.fillStyle = '#71717A';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillText(`github.com/${PROJECT_META.githubSlug} · 100% on-device`, padX, height - 48);
  }

  return canvas;
}

export function ExportModal({ profile, stats, onClose }: ExportModalProps) {
  const [format, setFormat] = useState<PosterFormat>('landscape');
  const [exported, setExported] = useState<string | null>(null);

  const handleDownloadPng = () => {
    const canvas = drawWrappedPosterCanvas(profile, stats, format);
    const link = document.createElement('a');
    link.download = `agentwrapped-2026-${profile.handle}-${format}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setExported(`Saved ${format === 'story' ? '1080×1920 Story' : '1200×630 Social'} PNG`);
    window.setTimeout(() => setExported(null), 2600);
  };

  const handleDownloadJson = () => {
    const summary = {
      generatedBy: `AgentWrapped 2026 (${PROJECT_META.githubUrl})`,
      handle: profile.handle,
      fullName: profile.fullName,
      totalTokens: stats.totalTokens,
      activeDays: stats.activeDays,
      longestStreakDays: stats.longestStreakDays,
      cacheHitRatePct: Number(stats.cacheHitRatePct.toFixed(1)),
      archetype: stats.archetype.title,
      agents: stats.agents.map((a) => ({
        agent: a.label,
        totalTokens: a.totalTokens,
        sharePct: Number(a.sharePct.toFixed(1)),
      })),
    };
    const blob = new Blob([JSON.stringify(summary, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentwrapped-2026-${profile.handle}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExported('Saved sanitized JSON summary');
    window.setTimeout(() => setExported(null), 2600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-poster-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111114] p-6 text-white sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-zinc-400">Offline Canvas Export</p>
            <h2
              id="export-poster-title"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-white"
            >
              Download Wrapped Poster
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          Renders your unique generative waveform, token totals, and archetype directly inside your
          browser as a crisp PNG poster — zero server uploads.
        </p>

        {/* Format switcher */}
        <div className="mt-6 flex gap-1.5 rounded-lg bg-[#18181B] p-1">
          <button
            type="button"
            onClick={() => setFormat('landscape')}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              format === 'landscape'
                ? 'bg-white text-[#09090B]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Social Card (1200×630)
          </button>
          <button
            type="button"
            onClick={() => setFormat('story')}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              format === 'story'
                ? 'bg-white text-[#09090B]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Vertical Story (1080×1920)
          </button>
        </div>

        {exported && (
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{exported}</span>
          </p>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF5526] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E04419]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download {format === 'story' ? 'Story' : 'Social'} PNG</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="min-h-[42px] w-full rounded-xl bg-[#18181B] px-5 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            Download Sanitized Summary JSON
          </button>
        </div>
      </div>
    </div>
  );
}
