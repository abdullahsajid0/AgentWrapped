import type { AgentId } from '../../../core/models/domain';
import { AGENT_SVG_PATHS } from '../../../core/ui/AgentIcons';

/**
 * Draws accurate official vector IDE / AI coding agent marks directly on a 2D Canvas
 * using Path2D from the shared 24x24 brand SVG paths so exported PNG posters,
 * 8-Slide PDFs, and Carousel packs match the exact UI icons.
 */
export function drawAgentIconOnCanvas(
  ctx: CanvasRenderingContext2D,
  agent: AgentId,
  cx: number,
  cy: number,
  size: number,
  color: string,
  badgeBg?: string
) {
  ctx.save();

  if (badgeBg) {
    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  const pathData = AGENT_SVG_PATHS[agent] ?? AGENT_SVG_PATHS.custom;
  const scale = size / 24;

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-12, -12);
  ctx.fillStyle = color;

  if (typeof Path2D !== 'undefined') {
    const p = new Path2D(pathData);
    ctx.fill(p, 'evenodd');
  } else {
    ctx.beginPath();
    ctx.arc(12, 12, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
