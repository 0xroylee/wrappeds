import { WATERMARK_TEXT } from '../config/brand';
import { type AssetLookup, type Ctx2D, type Scene, STAGE, type Template } from '../templates/contract';
import { drawWatermark } from './watermark';

/** The one way to draw a frame. The watermark is drawn last, out of the template's reach. */
export function renderFrame(
  ctx: Ctx2D,
  frame: number,
  scene: Scene,
  tpl: Template,
  assets: AssetLookup,
  scale: number,
): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.save();
  tpl.draw(ctx, frame, scene, assets);
  ctx.restore();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (tpl.brandCardAt === undefined || frame < tpl.brandCardAt) drawWatermark(ctx, WATERMARK_TEXT);
}
