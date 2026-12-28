import { WATERMARK_TEXT } from '../config/brand';
import { type AssetLookup, type Ctx2D, type Scene, STAGE, type Template } from '../templates/contract';
import { diaryClosing } from '../templates/diary';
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
  if (tpl.id === 'diary') {
    ctx.save();
    ctx.font = '42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = diaryClosing(frame, scene.photos.length) ? '#34261e' : '#fffaf2';
    ctx.fillText(WATERMARK_TEXT, STAGE.width / 2, STAGE.height - 45);
    ctx.restore();
    return;
  }
  if (tpl.brandCardAt === undefined || frame < tpl.brandCardAt) drawWatermark(ctx, WATERMARK_TEXT);
}
