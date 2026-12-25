import { useEffect, useRef } from 'react';
import type { Dictionary } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { templates } from '../../templates/registry';
import { Art } from '../Dusk';
import TemplateArt from '../TemplateArt';
import { templateName } from '../template-names';

export default function TemplatePicker({
  t,
  selected,
  disabled,
  onSelect,
}: {
  t: Dictionary;
  selected: TemplateId;
  disabled: boolean;
  onSelect: (id: TemplateId) => void;
}) {
  // More templates than fit: the row scrolls sideways, and the chosen one is brought into it.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  return (
    <div
      ref={row}
      role="group"
      aria-label={t.templatePicker}
      // The padding keeps the ring and the dot of the chosen one inside the scrolling box; the margins give the room back.
      className="-mx-1 -mt-1 -mb-1.5 flex shrink-0 scroll-px-1 gap-1 overflow-x-auto px-1 pt-1 pb-2.5 [scrollbar-width:none]"
    >
      {Object.values(templates).map(({ id }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={id === selected}
          onClick={() => onSelect(id)}
          // The amber dot under the chosen name hangs below the button, so the row keeps its height.
          className="group relative flex w-17.5 shrink-0 flex-col items-center gap-1 font-hand text-[13.5px] leading-4.5 text-cream/76 after:absolute after:-bottom-1.5 after:size-1.25 after:rounded-full aria-pressed:text-cream aria-pressed:after:bg-accent disabled:opacity-40"
        >
          <span aria-hidden="true" className="relative grid size-15 place-items-center">
            <span className="block size-13 overflow-hidden rounded-full">
              <TemplateArt kind={id} t={t} circle />
            </span>
            <Art name="ring" width={68} height={68} lazy={false} className="absolute -inset-1 hidden max-w-none group-aria-pressed:block" />
          </span>
          {templateName(t, id)}
        </button>
      ))}
    </div>
  );
}
