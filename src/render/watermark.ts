import { type Ctx2D, STAGE } from '../templates/contract';

export function drawWatermark(ctx: Ctx2D, text: string): void {
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 6;
  // A dark edge keeps the white letters legible on the light templates.
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.strokeText(text, STAGE.width - 32, STAGE.height - 32);
  ctx.shadowColor = 'transparent';
  ctx.fillText(text, STAGE.width - 32, STAGE.height - 32);
  ctx.restore();
}
