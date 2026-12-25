import type { Template, TemplateId } from './contract';
import { flash } from './flash';

export const templates = { flash } satisfies Partial<Record<TemplateId, Template>>;
