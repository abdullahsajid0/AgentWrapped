import {
  AGENT_CATALOG,
  PASSPORT_THEMES,
  type AggregatedStats,
  type HolderProfile,
} from '../../../core/models/domain';
import {
  buildMrzLines,
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
} from '../../../core/utils/formatters';

export function renderPassportCardToCanvas(
  canvas: HTMLCanvasElement,
  profile: HolderProfile,
  stats: AggregatedStats
): void {
  const width = 1200;
  const height = 675;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = PASSPORT_THEMES[profile.theme];

  // Outer warm archival canvas frame
  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(0, 0, width, height);

  // Inner open-booklet container
  const pad = 28;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;

  // Left Cover Panel (420px wide)
  const leftW = 410;
  ctx.fillStyle = theme.coverBg;
  ctx.fillRect(pad, pad, leftW, cardH);

  // Subtle foil frame on cover
  ctx.strokeStyle = `${theme.foilText}55`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad + 18, pad + 18, leftW - 36, cardH - 36);

  // Cover top text
  ctx.fillStyle = theme.foilText;
  ctx.textAlign = 'center';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DEVELOPER ARCHIVE · 2026', pad + leftW / 2, pad + 72);

  ctx.font = '600 32px "Fraunces", Georgia, serif';
  ctx.fillText('AGENT PASSPORT', pad + leftW / 2, pad + 114);

  // Geometric Astrolabe Emblem (crisp vector foil)
  const cx = pad + leftW / 2;
  const cy = pad + 285;
  ctx.strokeStyle = theme.foilText;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Compass rays
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 20, cy + Math.sin(angle) * 20);
    ctx.lineTo(cx + Math.cos(angle) * 94, cy + Math.sin(angle) * 94);
    ctx.stroke();
  }

  // Cover bottom identity
  ctx.fillStyle = theme.foilText;
  ctx.font = '500 22px "Fraunces", Georgia, serif';
  ctx.fillText(profile.fullName, cx, pad + 448);

  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText(stats.passportNumber, cx, pad + 478);

  ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = `${theme.foilText}B3`;
  ctx.fillText('100% ON-DEVICE VERIFIED', cx, pad + 566);

  // Right Archival Ledger Page
  const rightX = pad + leftW;
  const rightW = cardW - leftW;
  ctx.fillStyle = '#FBF9F4';
  ctx.fillRect(rightX, pad, rightW, cardH);

  // Subtle guilloche lines clipped strictly inside the right page
  ctx.save();
  ctx.beginPath();
  ctx.rect(rightX, pad, rightW, cardH);
  ctx.clip();
  ctx.strokeStyle = 'rgba(27, 54, 93, 0.06)';
  ctx.lineWidth = 1;
  for (let r = 80; r <= 240; r += 28) {
    ctx.beginPath();
    ctx.arc(rightX + rightW - 110, pad + 180, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Right page header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#57534E';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2026 AI CODING AGENT WRAPPED', rightX + 40, pad + 56);

  ctx.fillStyle = '#181715';
  ctx.font = '600 34px "Fraunces", Georgia, serif';
  ctx.fillText(stats.archetype.title, rightX + 40, pad + 102);

  ctx.fillStyle = '#57534E';
  ctx.font = '400 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`@${profile.handle}  ·  ${profile.homeCity}  ·  ${profile.primaryStack}`, rightX + 40, pad + 130);

  // Hairline rule
  ctx.strokeStyle = '#D6D3D1';
  ctx.beginPath();
  ctx.moveTo(rightX + 40, pad + 154);
  ctx.lineTo(rightX + rightW - 40, pad + 154);
  ctx.stroke();

  // Giant Hero Token Metric
  ctx.fillStyle = '#57534E';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TOTAL TOKENS PROCESSED IN 2026', rightX + 40, pad + 190);

  ctx.fillStyle = '#1B365D';
  ctx.font = '600 62px "Fraunces", Georgia, serif';
  ctx.fillText(formatCompactTokens(stats.totalTokens), rightX + 40, pad + 256);

  // 4 Key Stats Grid
  const topAgent = stats.agents[0];
  const topModel = stats.models[0];
  const statItems = [
    { label: 'PRIMARY AGENT', value: topAgent ? topAgent.label : '—' },
    { label: 'TOP MODEL', value: topModel ? topModel.model : '—' },
    { label: 'CACHE HIT RATE', value: `${stats.cacheHitRatePct.toFixed(1)}%` },
    { label: 'LONGEST STREAK', value: `${stats.longestStreakDays} days` },
    { label: 'SESSIONS / TOOLS', value: `${stats.totalSessions} / ${formatExactNumber(stats.totalToolCalls)}` },
    { label: 'CACHE SAVINGS', value: formatCurrencyUsd(stats.estimatedCacheSavingsUsd) },
  ];

  statItems.forEach((item, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const sx = rightX + 40 + col * 224;
    const sy = pad + 312 + row * 82;

    ctx.fillStyle = '#78716C';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(item.label, sx, sy);

    ctx.fillStyle = '#181715';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    const clipped = item.value.length > 18 ? `${item.value.slice(0, 17)}…` : item.value;
    ctx.fillText(clipped, sx, sy + 28);
  });

  // Earned Stamp Seal Badge on top right of page
  const sealX = rightX + rightW - 115;
  const sealY = pad + 218;
  ctx.save();
  ctx.translate(sealX, sealY);
  ctx.rotate(-0.08);
  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9A3412';
  ctx.textAlign = 'center';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('VISAS', 0, -14);
  ctx.font = '600 22px "Fraunces", Georgia, serif';
  ctx.fillText(`${stats.earnedStampCount}/${stats.stamps.length}`, 0, 12);
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.fillText('CLEARED 2026', 0, 28);
  ctx.restore();

  // MRZ Footer Strip
  const primaryCode = topAgent ? AGENT_CATALOG[topAgent.agent].shortCode : 'AGV';
  const [mrz1, mrz2] = buildMrzLines(profile, stats.passportNumber, primaryCode);
  const mrzY = pad + cardH - 96;
  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(rightX + 36, mrzY, rightW - 72, 66);
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 1;
  ctx.strokeRect(rightX + 36, mrzY, rightW - 72, 66);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#44403C';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText(mrz1, rightX + 52, mrzY + 26);
  ctx.fillText(mrz2, rightX + 52, mrzY + 50);

  // Outer hairline border around whole booklet
  ctx.strokeStyle = '#C7C1B5';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, pad, cardW, cardH);
}

export function buildShareableTextSummary(profile: HolderProfile, stats: AggregatedStats): string {
  const topAgent = stats.agents[0];
  const topModel = stats.models[0];
  const agentList = stats.agents
    .slice(0, 4)
    .map((a) => `${a.label} (${a.sharePct.toFixed(0)}%)`)
    .join(' · ');

  return [
    `AgentPass 2026 — ${profile.fullName} (@${profile.handle})`,
    `Archetype: ${stats.archetype.title} [${stats.passportNumber}]`,
    `Total Tokens: ${formatCompactTokens(stats.totalTokens)} (${formatExactNumber(stats.totalTokens)} exact)`,
    `Primary Co-Pilot: ${topAgent ? `${topAgent.label} (${formatCompactTokens(topAgent.totalTokens)})` : '—'}`,
    `Top Model: ${topModel ? topModel.model : '—'}`,
    `Cache Hit Rate: ${stats.cacheHitRatePct.toFixed(1)}% (est. ${formatCurrencyUsd(stats.estimatedCacheSavingsUsd)} saved)`,
    `Cadence: ${stats.activeDays} active days · ${stats.longestStreakDays}-day streak · Peak ${stats.peakHourLabel}`,
    `Fleet: ${agentList || '—'}`,
    `Visas Stamped: ${stats.earnedStampCount}/${stats.stamps.length} · 100% On-Device`,
  ].join('\n');
}
