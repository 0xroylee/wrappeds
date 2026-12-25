import type { Template, TemplateId } from './contract';
import { film } from './film';
import { flash } from './flash';
import { grid } from './grid';
import { months } from './months';
import { polaroid } from './polaroid';

/** In the order they are offered. */
export const templates: Record<TemplateId, Template> = { flash, polaroid, film, grid, months };
