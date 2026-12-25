import type { Ctx2D, Scene, ScenePhoto } from '../contract';

/** Fills the box with the photo and cuts off what overflows. `zoom` above 1 moves in on the centre. */
export function coverPhoto(
  ctx: Ctx2D,
  image: CanvasImageSource,
  photo: ScenePhoto,
  x: number,
  y: number,
  width: number,
  height: number,
  zoom = 1,
) {
  const h = Math.max(height, width / photo.aspect) * zoom;
  const w = h * photo.aspect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
  ctx.restore();
}

/** Anton for Latin letters and digits, the locale's own face for the rest. */
export const displayFont = (scene: Scene) => `Anton, ${scene.fontStack}`;

type TextStyle = { size: number; family: string; color: string; maxWidth: number; weight?: number; align?: CanvasTextAlign };

/** One line, centred on `y`. Text that is too wide gets smaller, not squeezed. */
export function fitText(ctx: Ctx2D, text: string, x: number, y: number, style: TextStyle) {
  const { size, family, color, maxWidth, weight = 400, align = 'center' } = style;
  const font = (px: number) => `${weight} ${px}px ${family}`;
  ctx.font = font(size);
  const { width } = ctx.measureText(text);
  if (width > maxWidth) ctx.font = font(Math.floor((size * maxWidth) / width));
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
}

/** Runs `draw` scaled and turned around the point `(x, y)`, which becomes the origin. */
export function placed(ctx: Ctx2D, x: number, y: number, scale: number, radians: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(radians);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

/** The size of a photo that keeps its shape and fills a box of this size, or with `inside` fits in it. */
export function sized(aspect: number, width: number, height: number, inside = false) {
  const wide = inside ? aspect > width / height : aspect < width / height;
  return wide ? { width, height: width / aspect } : { width: height * aspect, height };
}

/** A white card with one line on it, centred on the origin. For the thanks at the end of a pile of photos. */
export function noteCard(ctx: Ctx2D, text: string, family: string) {
  const card = { width: 780, height: 300 };
  ctx.fillStyle = 'rgba(20, 16, 12, 0.22)';
  ctx.fillRect(-card.width / 2 + 10, -card.height / 2 + 18, card.width, card.height);
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(-card.width / 2, -card.height / 2, card.width, card.height);
  fitText(ctx, text, 0, 6, { size: 104, family, color: '#17171b', maxWidth: card.width - 110 });
}
