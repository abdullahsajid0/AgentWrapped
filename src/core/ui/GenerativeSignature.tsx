import type { AggregatedStats, AgentId } from '../models/domain';

export const WRAPPED_AGENT_PALETTE: Record<AgentId, string> = {
  antigravity: '#3B82F6', // electric cobalt
  codex: '#10B981',       // crisp emerald
  'claude-code': '#FF5526', // vermilion signal
  'gemini-cli': '#60A5FA', // sky blue
  cursor: '#F59E0B',      // warm amber
  opencode: '#A855F7',    // editorial violet
  windsurf: '#14B8A6',    // deep teal
  aider: '#EC4899',       // magenta ink
  custom: '#A1A1AA',      // neutral zinc
};

/**
 * Generates a unique, deterministic radial acoustic/orbital graphic driven
 * directly by the user's 24-hour rhythm, 12-month velocity, and top-agent palette.
 * Every developer gets a distinct visual fingerprint with zero generic stock art.
 */
export function TokenSignatureSculpture({
  stats,
  className = 'w-full h-full',
}: {
  stats: AggregatedStats;
  className?: string;
}) {
  const leadColor = stats.agents[0]
    ? WRAPPED_AGENT_PALETTE[stats.agents[0].agent]
    : '#FF5526';
  const secondColor = stats.agents[1]
    ? WRAPPED_AGENT_PALETTE[stats.agents[1].agent]
    : '#3B82F6';
  const thirdColor = stats.agents[2]
    ? WRAPPED_AGENT_PALETTE[stats.agents[2].agent]
    : '#10B981';

  const maxHour = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));

  const cx = 200;
  const cy = 200;

  // Build smooth closed polar waveform from 24 hourly buckets
  const buildPolarPath = (
    values: number[],
    maxVal: number,
    baseR: number,
    amp: number,
    phaseOffset = 0
  ): string => {
    const n = values.length;
    if (n === 0) return '';
    const pts = values.map((v, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2 + phaseOffset;
      const ratio = Math.min(1, v / maxVal);
      const r = baseR + ratio * amp;
      return {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      };
    });

    let d = '';
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      if (i === 0) {
        d += `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} `;
      }
      d += `C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} `;
    }
    return d + 'Z';
  };

  const outerWave = buildPolarPath(
    stats.hourly.map((h) => h.totalTokens),
    maxHour,
    92,
    78
  );
  const midWave = buildPolarPath(
    stats.monthly.map((m) => m.totalTokens),
    maxMonth,
    66,
    58,
    Math.PI / 12
  );

  // 24 radial frequency rays scaled by hourly volume
  const rays = stats.hourly.map((h, i) => {
    const angle = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const ratio = h.totalTokens / maxHour;
    const r1 = 56;
    const r2 = 64 + ratio * 106;
    return {
      key: h.hour,
      x1: cx + Math.cos(angle) * r1,
      y1: cy + Math.sin(angle) * r1,
      x2: cx + Math.cos(angle) * r2,
      y2: cy + Math.sin(angle) * r2,
      isPeak: h.hour === stats.peakHour,
      opacity: 0.22 + ratio * 0.72,
    };
  });

  // Agent share arcs along inner orbit
  let cursorAngle = -Math.PI / 2;
  const agentArcs = stats.agents.slice(0, 5).map((a) => {
    const sweep = Math.max(0.12, (a.sharePct / 100) * Math.PI * 2 - 0.06);
    const start = cursorAngle;
    const end = cursorAngle + sweep;
    cursorAngle = end + 0.06;
    const r = 49;
    const x1 = cx + Math.cos(start) * r;
    const y1 = cy + Math.sin(start) * r;
    const x2 = cx + Math.cos(end) * r;
    const y2 = cy + Math.sin(end) * r;
    const largeArc = sweep > Math.PI ? 1 : 0;
    return {
      id: a.agent,
      color: WRAPPED_AGENT_PALETTE[a.agent],
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    };
  });

  return (
    <svg
      viewBox="0 0 400 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Generative 2026 token velocity graphic derived from your coding hours and agent mix"
    >
      <defs>
        <radialGradient id="aw-aura-a" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={leadColor} stopOpacity="0.65" />
          <stop offset="65%" stopColor={secondColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#09090B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="aw-stroke-grad" x1="0" y1="0" x2="400" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={leadColor} />
          <stop offset="50%" stopColor={secondColor} />
          <stop offset="100%" stopColor={thirdColor} />
        </linearGradient>
      </defs>

      {/* Atmospheric sculpted radial glow */}
      <circle cx={cx} cy={cy} r="185" fill="url(#aw-aura-a)" />

      {/* Outer waveform fill & contour */}
      <path d={outerWave} fill={leadColor} fillOpacity="0.16" stroke="url(#aw-stroke-grad)" strokeWidth="1.75" />

      {/* Mid monthly rhythm wave */}
      <path d={midWave} fill={secondColor} fillOpacity="0.22" stroke="#FAFAFA" strokeOpacity="0.35" strokeWidth="1.25" />

      {/* 24-hour radial ticks */}
      {rays.map((ray) => (
        <line
          key={ray.key}
          x1={ray.x1.toFixed(1)}
          y1={ray.y1.toFixed(1)}
          x2={ray.x2.toFixed(1)}
          y2={ray.y2.toFixed(1)}
          stroke={ray.isPeak ? '#FAFAFA' : leadColor}
          strokeWidth={ray.isPeak ? 2.8 : 1.35}
          strokeOpacity={ray.isPeak ? 1 : ray.opacity}
          strokeLinecap="round"
        />
      ))}

      {/* Inner core & agent proportion arcs */}
      <circle cx={cx} cy={cy} r="43" fill="#09090B" />
      {agentArcs.map((arc) => (
        <path
          key={arc.id}
          d={arc.d}
          stroke={arc.color}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/**
 * Clean architectural area ribbon charting 12-month token velocity
 * with zero gridline clutter.
 */
export function VelocityHorizonRibbon({
  monthly,
  accentHex = '#FF5526',
}: {
  monthly: AggregatedStats['monthly'];
  accentHex?: string;
}) {
  const width = 640;
  const height = 140;
  const maxVal = Math.max(1, ...monthly.map((m) => m.totalTokens));
  const stepX = width / Math.max(1, monthly.length - 1);

  const points = monthly.map((m, i) => ({
    x: i * stepX,
    y: height - 18 - (m.totalTokens / maxVal) * (height - 34),
    label: m.label.slice(0, 3),
    isPeak: m.totalTokens === maxVal && maxVal > 0,
  }));

  let linePath = '';
  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    if (i === 0) {
      linePath += `M ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    } else {
      const prev = points[i - 1];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      linePath += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
  }

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const peakPt = points.find((pt) => pt.isPeak);

  return (
    <div className="w-full">
      <div className="relative h-32 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Monthly token velocity curve from January to December 2026"
        >
          <defs>
            <linearGradient id="aw-ribbon-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.45" />
              <stop offset="100%" stopColor={accentHex} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#aw-ribbon-fill)" />
          <path
            d={linePath}
            fill="none"
            stroke={accentHex}
            strokeWidth="2.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {peakPt && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
            style={{
              left: `${(peakPt.x / width) * 100}%`,
              top: `${(peakPt.y / height) * 100}%`,
              boxShadow: `0 0 0 2.5px ${accentHex}`,
            }}
          />
        )}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-zinc-500">
        {monthly.map((m) => (
          <span key={m.monthIndex}>{m.label.slice(0, 1)}</span>
        ))}
      </div>
    </div>
  );
}
