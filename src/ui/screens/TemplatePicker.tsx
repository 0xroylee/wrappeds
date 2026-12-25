import type { Dictionary } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { templates } from '../../templates/registry';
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
    <div role="group" aria-label={t.templatePicker} className="flex shrink-0 justify-center gap-1 disabled:opacity-40">
      {Object.values(templates).map(({ id }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={id === selected}
          onClick={() => onSelect(id)}
          className="group flex w-17.5 flex-col items-center gap-1 text-xs font-semibold text-neutral-400 aria-pressed:text-white disabled:opacity-40"
        >
          <span
            aria-hidden="true"
            className="grid size-15 place-items-center rounded-full ring-white ring-inset group-aria-pressed:ring-2"
          >
            <span className="circ flex size-13 items-center justify-center overflow-hidden rounded-full">
              <TemplateArt kind={id} t={t} />
            </span>
          </span>
          {templateName(t, id)}
        </button>
      ))}
    </div>
  );
}
