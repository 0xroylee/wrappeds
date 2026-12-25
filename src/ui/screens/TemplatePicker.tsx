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
  return (
    <div role="group" aria-label={t.templatePicker} className="flex shrink-0 justify-center gap-1 pb-1 disabled:opacity-40">
      {Object.values(templates).map(({ id }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={id === selected}
          onClick={() => onSelect(id)}
          // The amber dot under the chosen name hangs below the button, so the row keeps its height.
          className="group relative flex w-17.5 flex-col items-center gap-1 font-hand text-[13.5px] leading-4.5 text-cream/76 after:absolute after:-bottom-1.5 after:size-1.25 after:rounded-full aria-pressed:text-cream aria-pressed:after:bg-accent enabled:hover:text-cream enabled:hover:brightness-115 disabled:opacity-40"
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
