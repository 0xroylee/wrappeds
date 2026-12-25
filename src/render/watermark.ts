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
  ctx.fillText(text, STAGE.width - 32, STAGE.height - 32);
  ctx.restore();
}
