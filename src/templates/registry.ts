import type { Template, TemplateId } from './contract';
import { dump, walk, magazine, doodle, letter } from './stories';
import { diary } from './diary';
import { film } from './film';
import { flash } from './flash';
import { grid } from './grid';
import { months } from './months';
import { mosaic } from './mosaic';
import { nest } from './nest';
import { pairs } from './pairs';
import { pile } from './pile';
import { polaroid } from './polaroid';
import { portal } from './portal';
import { rollover } from './rollover';
import { timeline } from './timeline';
import { sticker } from './sticker';

/** Every template a saved video may have been made with. */
export const templates: Record<TemplateId, Template> = {
  dump, walk, magazine, doodle, letter,
  diary,
  flash,
  polaroid,
  film,
  grid,
  months,
  nest,
  pairs,
  pile,
  rollover,
  sticker,
  portal,
  mosaic,
  timeline,
};

/** Whether the template draws a photo's caption. Where it does not, there is nowhere to write one. */
export const drawsCaption = (id: TemplateId) => ['diary', 'dump', 'walk', 'magazine', 'doodle', 'letter', 'polaroid', 'months'].includes(id);

/** The ones a person can pick, in the order they are shown. The others only play videos that were made with them. */
export const offered: readonly Template[] = [timeline, nest, pairs, pile, rollover, sticker, portal, mosaic, diary, dump, walk, magazine, doodle, letter];
