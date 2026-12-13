import type { AgentId } from '../../../core/models/domain';

/**
 * Draws crisp vector IDE / AI coding agent marks directly on a 2D Canvas
 * so exported PNG posters, 8-Slide PDFs, and Carousel decks display recognizable tool marks.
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
    ctx.arc(cx, cy, size * 0.68, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(cx, cy);
  const r = size * 0.42;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.8, size * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (agent) {
    case 'claude-code': {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * -r, Math.sin(a) * -r);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'codex': {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.26);
      ctx.lineTo(-r * 0.04, 0);
      ctx.lineTo(-r * 0.36, r * 0.26);
      ctx.moveTo(r * 0.1, r * 0.26);
      ctx.lineTo(r * 0.42, r * 0.26);
      ctx.stroke();
      break;
    }

    case 'antigravity': {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, r * 0.85);
      ctx.lineTo(0, r * 0.45);
      ctx.lineTo(-r * 0.85, r * 0.85);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cursor': {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(-Math.PI / 6) * r, Math.sin(-Math.PI / 6) * r);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((-5 * Math.PI) / 6) * r, Math.sin((-5 * Math.PI) / 6) * r);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, r);
      ctx.stroke();
      break;
    }

    case 'gemini-cli': {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0);
      ctx.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
      ctx.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0);
      ctx.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'windsurf': {
      [-r * 0.28, r * 0.3].forEach((oy) => {
        ctx.beginPath();
        ctx.moveTo(-r, oy);
        ctx.bezierCurveTo(-r * 0.4, oy - r * 0.55, r * 0.4, oy + r * 0.55, r, oy);
        ctx.stroke();
      });
      break;
    }

    default: {
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.55);
      ctx.lineTo(-r * 0.92, 0);
      ctx.lineTo(-r * 0.42, r * 0.55);
      ctx.moveTo(r * 0.42, -r * 0.55);
      ctx.lineTo(r * 0.92, 0);
      ctx.lineTo(r * 0.42, r * 0.55);
      ctx.moveTo(r * 0.18, -r * 0.65);
      ctx.lineTo(-r * 0.18, r * 0.65);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
