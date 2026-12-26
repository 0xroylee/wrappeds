import { SheetHeader } from './EditorSheet';
import { type Dictionary, fill } from '../../i18n';
import { type Adjustment, controls, preset, reshuffle, SPEED } from '../../templates/adjustments';
import type { TemplateId } from '../../templates/contract';
import Icon from '../Icon';
import { templateName } from '../template-names';
import css from './editor.module.css';

type Mode = 'speed' | 'tune';
export type Panel = { mode: Mode; value: Adjustment };

function Choices({ label, values, selected, onChange }: {
  label: string; values: readonly string[]; selected: number; onChange: (i: number) => void;
}) {
  return (
    <fieldset aria-label={label} className={css.choices}>
      {values.map((text, i) => (
        <button key={text} type="button" aria-pressed={selected === i} onClick={() => onChange(i)}>
          {selected === i && values.length <= 3 && <Icon name="check" className="size-4" />}
          {text}
        </button>
      ))}
    </fieldset>
  );
}

function Slider({ label, display, value, limits, onChange }: {
  label: string; display: string; value: number; limits: { min: number; max: number; step?: number }; onChange: (n: number) => void;
}) {
  const { min, max, step = 1 } = limits;
  return (
    <label className={css.slider}>
      <span>{label}<output>{display}</output></span>
      <input type="range" aria-label={label} aria-valuetext={display} min={min} max={max} step={step} value={value}
        style={{ '--played': (100 * (value - min)) / (max - min) + '%' } as React.CSSProperties}
        onChange={event => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  );
}

const speeds = [75, 90, 100, 125, 150, 200];
const styles = ['soft', 'original', 'dynamic'] as const;

export default function AdjustmentSheet({ ref, t, id, panel, seconds, onChange, onClose }: {
  ref: React.Ref<HTMLElement>; t: Dictionary; id: TemplateId; panel: Panel; seconds: number;
  onChange: (next: Adjustment) => void; onClose: (save: boolean) => void;
}) {
  const { mode, value } = panel;
  const spec = controls[id]!;
  const title = mode === 'speed' ? t.speed : templateName(t, id);
  const amount = t[(id + 'Amount') as keyof Dictionary];
  const choice = t[(id + 'Choice') as keyof Dictionary];
  const options = t[(id + 'Options') as keyof Dictionary].split('|');
  const selected = styles.findIndex(style => {
    const { amount, option, speed } = preset(id, style);
    return amount === value.amount && option === value.option && speed === value.speed;
  });
  const speed = (n: number) => onChange({ ...value, speed: n });

  return (
    <section ref={ref} className={css.sheet} aria-label={title}>
      <SheetHeader t={t} title={title} onCancel={() => onClose(false)} onDone={() => onClose(true)} />
      {mode === 'tune' && (
        <Choices label={t.style} selected={selected} values={styles.map(s => t[s])}
          onChange={i => onChange({ ...preset(id, styles[i]), shuffle: value.shuffle })} />
      )}
      <Slider label={t.speed} display={value.speed / 100 + '× · ' + fill(t.durationLabel, Math.round(seconds * 10) / 10)}
        value={value.speed} limits={SPEED} onChange={speed} />
      {mode === 'speed' ? (
        <Choices label={t.speed} values={speeds.map(n => n / 100 + '×')} selected={speeds.indexOf(value.speed)}
          onChange={i => speed(speeds[i]!)} />
      ) : (
        <>
          <Slider label={amount} display={value.amount + (id === 'mosaic' ? ' px' : '%')} value={value.amount}
            limits={spec} onChange={amount => onChange({ ...value, amount })} />
          <strong>{choice}</strong>
          <Choices label={choice} values={options} selected={value.option} onChange={option => onChange({ ...value, option })} />
          <div className={css.sheetFoot}>
            <button type="button" disabled={selected === 1 && !value.shuffle} onClick={() => onChange(preset(id))}>
              <Icon name="reset" className="size-4.5" />{t.resetEffect}
            </button>
            {spec.shuffle && <button type="button" onClick={() => onChange(reshuffle(id, value))}>
              <Icon name="shuffle" className="size-4.5" />{t.shuffle}
            </button>}
          </div>
        </>
      )}
    </section>
  );
}
