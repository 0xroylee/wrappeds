import { SAMPLES } from '../config/samples';
import { type Locale, videoStrings } from '../i18n';
import { representativeFrame } from '../templates/adjustments';
import type { Scene, Template, TemplateId } from '../templates/contract';

// Original generated photographs used only for the diary story.
const diarySamples = Array.from({ length: 6 }, (_, i) => ({
  id: 'diary-' + i, file: `diary-${i}.webp`, width: 414, height: 623,
}));
const samplesFor = (id: TemplateId) => id === 'diary' ? diarySamples : SAMPLES;
const loading = new Map<string, Promise<Map<string, Blob>>>();

export function loadSamples(template: TemplateId): Promise<Map<string, Blob>> {
  const key = template === 'diary' ? 'diary' : 'default';
  const cached = loading.get(key);
  if (cached) return cached;
  const request = Promise.all(samplesFor(template).map(async ({ id, file }) => {
    const response = await fetch(`/samples/${file}`);
    if (!response.ok) throw new Error(`Could not load sample ${file}`);
    return [id, await response.blob()] as const;
  })).then((entries) => new Map(entries)).catch((error: unknown) => {
    loading.delete(key);
    throw error;
  });
  loading.set(key, request);
  return request;
}

export function sampleScene(templateId: TemplateId, locale: Locale): Scene {
  const coffee = { en: 'Coffee break', ja: '午後三時', 'zh-Hant': '午後三點', 'zh-Hans': '下午三点' };
  return {
    templateId,
    ...videoStrings(locale, templateId),
    photos: samplesFor(templateId).map(({ id, width, height }) => ({
      id, aspect: width / height, cutout: false,
      caption: id === 'diary-1' ? coffee[locale] + ' 15:08' : '',
    })),
    seed: 2026,
  };
}

const shares: Partial<Record<TemplateId, number>> = {
  diary: 0.96, timeline: 0.87, nest: 0.3, pairs: 0.97, pile: 0.97, rollover: 0.48, sticker: 0.3,
};

export function posterFrame(tpl: Template): number {
  if (['portal', 'dump', 'walk', 'magazine', 'doodle', 'letter'].includes(tpl.id)) return representativeFrame(tpl.id);
  return Math.floor(tpl.frames(samplesFor(tpl.id).length) * (shares[tpl.id] ?? 0.5));
}
