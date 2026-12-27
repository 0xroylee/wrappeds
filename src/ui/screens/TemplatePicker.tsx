import { useEffect, useEffectEvent, useRef } from 'react';
import { MIN_PHOTOS } from '../../core/timeline';
import type { Dictionary } from '../../i18n';
import { representativeFrame } from '../../templates/adjustments';
import { type Scene, STAGE, type TemplateId } from '../../templates/contract';
import { offered } from '../../templates/registry';
import type { Photo } from '../editor-state';
import { templateName } from '../template-names';
import css from './editor.module.css';

// One still per template. Only the small local thumbnails needed for the
// chosen frames are decoded. Discard their references after painting.
export default function TemplatePicker({ t, scene, photos, disabled, onSelect }: {
  t: Dictionary; scene: Scene; photos: readonly Photo[]; disabled: boolean; onSelect: (id: TemplateId) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const selected = scene.templateId;
  useEffect(() => {
    const button = row.current?.querySelector('[aria-pressed=true]');
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  // Changing only the selected template doesn't change any of the seven stills.
  const latestScene = useEffectEvent(() => scene);
  useEffect(() => {
    const stillScene = latestScene();
    let cancelled = false;
    const targets = row.current!.querySelectorAll('canvas');
    const images = new Map<string, HTMLImageElement>();
    async function paint() {
      await document.fonts.load('400 120px Anton');
      for (const [i, tpl] of offered.entries()) {
        if (cancelled) return;
        const canvas = targets[i]!;
        const ctx = canvas.getContext('2d')!;
        const f = representativeFrame(tpl.id);
        if (photos.length < MIN_PHOTOS) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          continue;
        }
        for (const { id } of tpl.assetsAt(f, stillScene)) {
          if (images.has(id)) continue;
          const img = new Image();
          img.src = photos.find(p => p.id === id)!.thumb;
          await img.decode();
          if (cancelled) return;
          images.set(id, img);
        }
        ctx.save();
        ctx.scale(canvas.width / STAGE.width, canvas.height / STAGE.height);
        tpl.draw(ctx, f, stillScene, id => images.get(id)!);
        ctx.restore();
      }
    }
    void paint().catch(() => { /* A revoked thumbnail can disappear while leaving or editing. */ });
    return () => { cancelled = true; };
  }, [photos, scene.title, scene.subtitle, scene.pairGroups]);
  return (
    <div ref={row} role="group" aria-label={t.templatePicker} className={css.rail}>
      {offered.map(({ id }) => (
        <button key={id} type="button" disabled={disabled} aria-pressed={id === selected} onClick={() => onSelect(id)}>
          <canvas aria-hidden="true" width={108} height={192} />
          {templateName(t, id)}
        </button>
      ))}
    </div>
  );
}
