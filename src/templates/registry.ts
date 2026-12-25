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

/** In the order they are offered. */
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
