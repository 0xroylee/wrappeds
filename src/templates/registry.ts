import type { Template, TemplateId } from './contract';
import { flash } from './flash';

export const templates: Partial<Record<TemplateId, Template>> & { flash: Template } = { flash };

export const templateOf = (id: TemplateId): Template => templates[id] ?? templates.flash;
