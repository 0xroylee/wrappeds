import { FPS } from '../core/timeline';
import { type Scene, STAGE, type Template } from './contract';
import { coverPhoto, displayFont, fitText } from './shared/draw';

// A photo every half beat at 120 beats a minute, under a year whose last digit rolls over to the next year.
// Its length does not depend on the number of photos: they come round again.
const TOTAL = 300;
/** Frames between cuts: a quarter of a second, so the cuts fall on 7 and 8 frames in turn. */
const CUT = 7.5;
/** The last photo stays for this many cuts. */
const REST = 4;
/** The frame at which the new year is in place. */
const ROLLED = 225;
const SIZE = 300;

const cuts = Math.floor(TOTAL / CUT);

function photoAt(frame: number, scene: Scene) {
  const cut = Math.floor(frame / CUT);
  const n = scene.photos.length;
  return { photo: scene.photos[cut < cuts - REST ? cut % n : n - 1]!, cut };
}

/** A title that is a year splits into the digits that stay and the ones that roll, before and after. */
function yearOf(title: string) {
  if (!/^\d{1,6}$/.test(title)) return null;
  const next = String(Number(title) + 1);
  if (next.length !== title.length) return { stays: '', from: title, to: next };
  let same = 0;
  while (title[same] === next[same]) same++;
  return { stays: title.slice(0, same), from: title.slice(same), to: next.slice(same) };
}

export const rollover: Template = {
  id: 'rollover',
  frames: () => TOTAL,
  durationFor: () => TOTAL / FPS,
  assetsAt: (frame, scene) => [{ id: photoAt(frame, scene).photo.id, tier: 'L' }],
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    const family = displayFont(scene);
    const { photo, cut } = photoAt(frame, scene);
    // A still photo drifts a little when it comes up. The last one does so once, then rests.
    const since = frame - Math.ceil(Math.min(cut, cuts - REST) * CUT);
    coverPhoto(ctx, assets(photo.id, 'L'), photo, 0, 0, width, height, 1.07 - 0.005 * Math.min(since, 8));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(0, 0, width, height);

    const year = yearOf(scene.title);
    ctx.font = `400 ${SIZE}px ${family}`;
    const scale = Math.min(1, 900 / ctx.measureText(scene.title).width);
    const size = SIZE * scale;
    ctx.font = `400 ${size}px ${family}`;
    const left = (width - ctx.measureText(scene.title).width) / 2;
    const middle = height / 2;
    const word = (text: string, x: number, y: number) => {
      ctx.font = `400 ${size}px ${family}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, x, y);
    };

    ctx.font = `400 ${size}px ${family}`;
    const stays = year ? ctx.measureText(year.stays).width : 900;
    // The two small lines keep to the digits that stay, clear of the ones that roll past above and below.
    // With no room there, they wait until the roll is over.
    const room = stays >= 200 ? stays - 12 : 900;
    ctx.globalAlpha = stays >= 200 ? 1 : Math.min(1, Math.max(0, (frame - ROLLED) / 10));
    fitText(ctx, '365 / 365', left + 4, middle - size * 0.62, { size: 58, family, color: '#fff', maxWidth: room, align: 'left' });
    fitText(ctx, scene.subtitle, left + 4, middle + size * 0.6, {
      size: 50,
      weight: 700,
      family,
      color: '#fff',
      maxWidth: room,
      align: 'left',
    });
    ctx.globalAlpha = 1;
    if (!year) {
      word(scene.title, left, middle);
      return;
    }
    word(year.stays, left, middle);
    const at = left + stays;
    // The old digits climb a line while the new ones come up from the line below. Nothing hides them on the way.
    const rolled = Math.min(1, frame / ROLLED);
    const line = size * 0.92;
    word(year.to, at, middle + (1 - rolled) * line);
    ctx.globalAlpha = 1 - Math.min(1, Math.max(0, (rolled - 0.72) / 0.28));
    word(year.from, at, middle - rolled * line);
  },
};
