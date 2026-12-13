import type { AggregatedStats, AgentId } from '../models/domain';

export const WRAPPED_AGENT_PALETTE: Record<AgentId, string> = {
  antigravity: '#1841C4', // ultramarine cobalt
  codex: '#126E4D',       // botanical emerald
  'claude-code': '#E03E26', // print vermilion
  'gemini-cli': '#2563EB', // editorial blue
  cursor: '#C47F08',      // ochre marigold
  opencode: '#7C3AED',    // iris ink
  windsurf: '#0F766E',    // deep teal
  aider: '#BE185D',       // carmine ink
  custom: '#57534E',      // stone ink
};

export interface SculptureTheme {
  surfaceBg: string;
  primaryInk: string;
  secondaryInk: string;
  accent: string;
  accentAlt: string;
}

const DEFAULT_THEME: SculptureTheme = {
  surfaceBg: '#1841C4',
  primaryInk: '#FFFFFF',
  secondaryInk: 'rgba(255,255,255,0.55)',
  accent: '#FFD147',
  accentAlt: '#F04E37',
};

/**
 * Deterministic risograph-inspired radial data sculpture driven by
 * the user's 24-hour coding rhythm, 12-month velocity, and agent proportions.
 */
export function TokenSignatureSculpture({
  stats,
  theme = DEFAULT_THEME,
  className = 'w-full h-full',
}: {
  stats: AggregatedStats;
  theme?: SculptureTheme;
  className?: string;
}) {
  const maxHour = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));

  const cx = 200;
  const cy = 200;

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
    76
  );
  const midWave = buildPolarPath(
    stats.monthly.map((m) => m.totalTokens),
    maxMonth,
    68,
    52,
    Math.PI / 12
  );

  const rays = stats.hourly.map((h, i) => {
    const angle = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const ratio = h.totalTokens / maxHour;
    const r1 = 56;
    const r2 = 64 + ratio * 104;
    return {
      key: h.hour,
      x1: cx + Math.cos(angle) * r1,
      y1: cy + Math.sin(angle) * r1,
      x2: cx + Math.cos(angle) * r2,
      y2: cy + Math.sin(angle) * r2,
      isPeak: h.hour === stats.peakHour,
      opacity: 0.28 + ratio * 0.65,
    };
  });

  let cursorAngle = -Math.PI / 2;
  const agentArcs = stats.agents.slice(0, 5).map((a, idx) => {
    const sweep = Math.max(0.14, (a.sharePct / 100) * Math.PI * 2 - 0.08);
    const start = cursorAngle;
    const end = cursorAngle + sweep;
    cursorAngle = end + 0.08;
    const r = 49;
    const x1 = cx + Math.cos(start) * r;
    const y1 = cy + Math.sin(start) * r;
    const x2 = cx + Math.cos(end) * r;
    const y2 = cy + Math.sin(end) * r;
    const largeArc = sweep > Math.PI ? 1 : 0;
    const arcColor =
      idx === 0 ? theme.accent : idx === 1 ? theme.accentAlt : theme.primaryInk;
    return {
      id: a.agent,
      color: arcColor,
      opacity: idx >= 2 ? 0.65 : 1,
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
      aria-label="Generative 2026 coding rhythm artwork derived from your hourly and monthly telemetry"
    >
      {/* Crisp orbital hairlines */}
      <circle cx={cx} cy={cy} r="172" stroke={theme.primaryInk} strokeOpacity="0.14" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx={cx} cy={cy} r="118" stroke={theme.primaryInk} strokeOpacity="0.12" strokeWidth="1" />

      {/* Outer hourly print wave */}
      <path d={outerWave} fill={theme.accent} fillOpacity="0.22" stroke={theme.accent} strokeWidth="2.25" />

      {/* Mid monthly harmonic contour */}
      <path d={midWave} fill={theme.accentAlt} fillOpacity="0.18" stroke={theme.primaryInk} strokeOpacity="0.7" strokeWidth="1.4" />

      {/* 24-hour radial ticks */}
      {rays.map((ray) => (
        <line
          key={ray.key}
          x1={ray.x1.toFixed(1)}
          y1={ray.y1.toFixed(1)}
          x2={ray.x2.toFixed(1)}
          y2={ray.y2.toFixed(1)}
          stroke={ray.isPeak ? theme.primaryInk : theme.accent}
          strokeWidth={ray.isPeak ? 3 : 1.5}
          strokeOpacity={ray.isPeak ? 1 : ray.opacity}
          strokeLinecap="round"
        />
      ))}

      {/* Inner core & proportional agent arcs */}
      <circle cx={cx} cy={cy} r="43" fill={theme.surfaceBg} />
      {agentArcs.map((arc) => (
        <path
          key={arc.id}
          d={arc.d}
          stroke={arc.color}
          strokeOpacity={arc.opacity}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/**
 * Clean full-width editorial velocity curve charting 12-month token volume.
 */
export function VelocityHorizonRibbon({
  monthly,
  accentHex = '#E03E26',
  labelColor = '#6B665E',
}: {
  monthly: AggregatedStats['monthly'];
  accentHex?: string;
  labelColor?: string;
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
  const gradId = `aw-ribbon-${accentHex.replace('#', '')}`;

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
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.28" />
              <stop offset="100%" stopColor={accentHex} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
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
      <div
        className="mt-2 flex justify-between font-mono text-[11px]"
        style={{ color: labelColor }}
      >
        {monthly.map((m) => (
          <span key={m.monthIndex}>{m.label.slice(0, 1)}</span>
        ))}
      </div>
    </div>
  );
}
