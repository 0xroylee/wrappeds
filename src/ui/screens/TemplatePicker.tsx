import type { Dictionary } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { offered } from '../../templates/registry';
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
    <div role="group" aria-label={t.templatePicker} className="flex shrink-0 justify-center gap-0.5 pb-1 max-[390px]:-mx-2 disabled:opacity-40">
      {offered.map(({ id }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={id === selected}
          onClick={() => onSelect(id)}
          // The amber dot under the chosen name hangs below the button, so the row keeps its height.
          className="group relative flex min-w-0 max-w-17.5 flex-1 flex-col items-center gap-1 font-hand text-[clamp(11px,3.4vw,13.5px)] whitespace-nowrap leading-4.5 text-cream/76 after:absolute after:-bottom-1.5 after:size-1.25 after:rounded-full aria-pressed:text-cream aria-pressed:after:bg-accent enabled:hover:text-cream enabled:hover:brightness-115 disabled:opacity-40"
        >
          <span aria-hidden="true" className="relative grid aspect-square w-full max-w-15 place-items-center">
            <span className="block size-[86.67%] overflow-hidden rounded-full">
              <TemplateArt kind={id} t={t} circle />
            </span>
            <Art name="ring" width={68} height={68} lazy={false} className="absolute -inset-[6.67%] hidden size-[113.34%] max-w-none group-aria-pressed:block" />
          </span>
          <span className="[&:lang(en)]:text-[clamp(10.5px,3vw,13.5px)] [&:lang(en)]:tracking-tighter">{templateName(t, id)}</span>
        </button>
      ))}
    </div>
  );
}
