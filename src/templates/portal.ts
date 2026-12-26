import { rng } from '../core/rng';
import { ease, FPS } from '../core/timeline';
import { type AssetReq, type Ctx2D, type Scene, type ScenePhoto, STAGE, type Template } from './contract';
import { coverPhoto, sized } from './shared/draw';
import { drawYear } from './shared/year';

const TOTAL = 400;
const { width, height } = STAGE;
const cx = width / 2;
const cy = height / 2;

// Travel in pairs on opposite sides of the year. The first six are already close
// to the camera. The next six fill the gaps behind them.
const ORIGINS = [
  [-323, -396], [315, 453], [154, -551], [-153, 570], [387, -53], [-391, 92],
  [-65, -307], [66, 342], [324, -314], [-302, 317], [-350, -102], [354, 139],
] as const;

function arrange(scene: Scene) {
  const hero = scene.photos.find((p) => !p.cutout) ?? scene.photos[0]!;
  const subject = scene.photos.find((p) => p !== hero && p.cutout);
  const photos = scene.photos.filter((p) => p !== hero && p !== subject);
  const random = rng(scene.seed);
  // Stagger a second pass around the year. A short album can loop, but an
  // earlier copy must have left the frame before the same photo comes back.
  const opening = Math.min(photos.length, ORIGINS.length);
  const arrivals = Math.max(photos.length - opening, Math.ceil(opening * 1.4));
  const count = opening + arrivals;
  const arrival = (i: number) => 94 + Math.round(215 * (i - opening) / (arrivals - 1));
  const cards = Array.from({ length: count }, (_, i) => {
    const photo = photos[i % photos.length]!;
    const first = i < opening;
    const start = first ? 14 + Math.round(22 * i / opening) : arrival(i);
    const next = i + photos.length;
    const end = first ? 88 + 135 * i / opening : Math.min(start + 157, next < count ? arrival(next) - 6 : Infinity);
    const [dx, dy] = ORIGINS[i % ORIGINS.length]!;
    const depth = !first && i % ORIGINS.length < 6 ? 0.9 : 1;
    const x = dx * depth + (random() - 0.5) * 42;
    const y = dy * depth + (random() - 0.5) * 58;
    const size = ((first && i < 6 ? 304 : 230) + random() * 40) * ((scene.adjustment?.amount ?? 100) / 100);
    const { width: w, height: h } = sized(Math.max(0.78, Math.min(1.65, photo.aspect)), size, size * 1.1, true);
    // When the trailing edge has passed either side of the stage it can be culled.
    const exitScale = Math.min((cx + 48) / Math.max(1, Math.abs(x) - w / 2), (cy + 48) / Math.max(1, Math.abs(y) - h / 2));
    const drift = (random() - 0.5) * [102, 0, 380][scene.adjustment?.option ?? 0]!;
    return { photo, start, end, x, y, w, h, exitScale, drift };
  });
  return { hero, subject, cards: cards.reverse() };
}

const plans = new WeakMap<Scene, ReturnType<typeof arrange>>();

function at(frame: number, scene: Scene) {
  let plan = plans.get(scene);
  if (!plan) plans.set(scene, (plan = arrange(scene)));
  return { ...plan, cards: plan.cards.filter((card) => frame >= card.start && frame < card.end) };
}

function shadow(ctx: Ctx2D, radius: number) {
  const pixels = radius * ctx.canvas.width / width;
  ctx.shadowColor = 'rgba(12, 10, 16, .38)';
  ctx.shadowBlur = pixels;
  ctx.shadowOffsetY = pixels * 0.32;
}

function picture(photo: ScenePhoto, tier: 'L' | 'S', frame: number): AssetReq {
  const sample = photo.samples ? Math.floor(frame) % photo.samples : undefined;
  return { id: photo.id, tier, sample };
}

export const portal: Template = {
  id: 'portal',
  soundtrack: 'portal',
  frames: () => TOTAL,
  durationFor: () => TOTAL / FPS,
  assetsAt(frame, scene) {
    const { hero, subject, cards } = at(frame, scene);
    const reqs: AssetReq[] = [picture(hero, 'L', frame)];
    if (subject) reqs.push({ id: subject.id, tier: 'C' });
    for (const { photo, start } of cards) reqs.push(picture(photo, 'S', frame - start));
    return reqs;
  },
  draw(ctx, frame, scene, assets) {
    const { hero, subject, cards } = at(frame, scene);
    const time = frame / (TOTAL - 1);
    const reveal = ease.smooth((frame - 6) / 6);
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, width, height);

    if (reveal > 0) {
      // A framed print expands beyond the screen, then the camera creeps forward.
      const push = 1 + 0.91 * ease.smooth(frame / 170) + 0.09 * time;
      const w = 808 * push;
      const h = 1020 * push;
      const x = cx - w / 2;
      const y = cy - h / 2;
      ctx.save();
      ctx.globalAlpha = reveal;
      ctx.save();
      shadow(ctx, 38);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 13, y - 13, w + 26, h + 26);
      ctx.restore();
      coverPhoto(ctx, assets(hero.id, 'L'), hero, x, y, w, h);
      const shade = ctx.createRadialGradient(cx, cy, 60, cx, cy, 680);
      shade.addColorStop(0, 'rgba(8,12,24,.42)');
      shade.addColorStop(1, 'rgba(8,12,24,.06)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    for (const card of cards) {
      const age = frame - card.start;
      const t = age / (card.end - card.start);
      // Project at constant speed in depth. Scale and position share the same vanishing point.
      const scale = 1 / (1 - t * (1 - 1 / card.exitScale));
      const w = card.w * scale;
      const h = card.h * scale;
      const x = cx + card.x * scale - w / 2 + card.drift * Math.sin(Math.PI * t);
      const y = cy + card.y * scale - h / 2;
      ctx.save();
      ctx.globalAlpha = ease.smooth((age + 1) / 4);
      shadow(ctx, 18);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.shadowColor = 'transparent';
      ctx.globalAlpha *= ease.smooth(age / 7);
      coverPhoto(ctx, assets(card.photo.id, 'S'), card.photo, x, y, w, h);
      ctx.restore();
    }

    if (subject) {
      const travel = 1 - (1 - time) ** 2.4;
      const side = 810 - 457 * travel;
      const size = sized(subject.aspect, side, side, true);
      const left = 154 + 349 * travel - size.width / 2;
      ctx.drawImage(assets(subject.id, 'C'), left, height - size.height, size.width, size.height);
    }

    ctx.save();
    ctx.fillStyle = reveal < 0.5 ? '#151515' : '#fff';
    if (reveal >= 0.5) shadow(ctx, 12);
    const year = Math.min(1, frame / (TOTAL - 9));
    drawYear(ctx, scene, {
      rolled: year,
      day: Math.round(365 * year),
      oldOpacity: 1 - ease.smooth((year - 0.59) / 0.4),
      nextOpacity: ease.smooth(year / 0.35),
    });
    ctx.restore();
  },
};
