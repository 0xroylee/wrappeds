import type { Template, TemplateId } from './contract';
import { film } from './film';
import { flash } from './flash';
import { grid } from './grid';
import { months } from './months';
import { nest } from './nest';
import { pairs } from './pairs';
import { pile } from './pile';
import { polaroid } from './polaroid';
import { rollover } from './rollover';
import { sticker } from './sticker';

/** Every template a saved video may have been made with. */
export const templates: Record<TemplateId, Template> = {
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
};

/** The ones a person can pick, in the order they are shown. The others only play videos that were made with them. */
export const offered: readonly Template[] = [nest, pairs, pile, rollover, sticker];
