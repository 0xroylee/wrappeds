import { BRAND, YEAR } from '../../config/brand';
import { type Dictionary, LOCALE_PATH, type Locale } from '../../i18n';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';

/** The initials of the product name, the last one in the accent colour. */
function Mark() {
  const initials = BRAND.match(/[A-Z]/g) ?? [BRAND[0]!];
  return (
    <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-lg bg-black font-display text-[13px] tracking-wide text-white">
      {initials.slice(0, -1).join('')}
      <span className="text-accent">{initials.at(-1)}</span>
    </span>
  );
}

function LanguageSwitch({ locale }: { locale: Locale }) {
  const options = [
    { id: 'zh-Hant', href: '/', label: '繁' },
    { id: 'zh-Hans', href: '/zh-cn', label: '简' },
  ] as const;
  return (
    <nav aria-label="Language" className="flex rounded-2xl bg-fill p-0.5 text-[13px] font-semibold">
      {options.map(({ id, href, label }) => (
        <a
          key={id}
          href={href}
          lang={id}
          aria-current={id === locale ? 'page' : undefined}
          className="relative grid h-7 w-10 place-items-center rounded-[14px] text-neutral-400 after:absolute after:-inset-y-2 after:inset-x-0 aria-[current=page]:bg-white aria-[current=page]:text-black aria-[current=page]:shadow-sm"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

const ph = (hue: number) => <span className="ph" style={{ '--h': hue } as React.CSSProperties} />;

/** Drawings of the five templates, in a 104×185 box. */
function Art({ kind, t }: { kind: 'flash' | 'polaroid' | 'film' | 'grid' | 'months'; t: Dictionary }) {
  if (kind === 'flash')
    return (
      <div className="art art-flash">
        {ph(12)}
        <span className="yy">{YEAR}</span>
        <span className="ss">{t.videoSubtitle}</span>
      </div>
    );
  if (kind === 'polaroid')
    return (
      <div className="art art-pola">
        <span className="cardp" style={{ left: 8, top: 30, rotate: '-9deg' }}>
          {ph(205)}
          <i />
        </span>
        <span className="cardp" style={{ left: 30, top: 84, rotate: '7deg' }}>
          {ph(335)}
          <i />
        </span>
      </div>
    );
  if (kind === 'film')
    return (
      <div className="art art-film">
        <span className="strip">
          {[40, 200, 110].map((hue, i) => (
            <span key={hue} className="fr ph" style={{ '--h': hue, top: 18 + i * 76 } as React.CSSProperties} />
          ))}
        </span>
      </div>
    );
  if (kind === 'grid')
    return (
      <div className="art art-grid">
        {[20, 70, 120, 150, 190, 230, 270, 310, 350].map((hue) => (
          <span key={hue} className="ph" style={{ '--h': hue } as React.CSSProperties} />
        ))}
      </div>
    );
  return (
    <div className="art art-months">
      <span className="mo">1月</span>
      <span className="en">JAN</span>
      {ph(30)}
      <i />
    </div>
  );
}

export default function HomeScreen({
  t,
  locale,
  ready,
  onPick,
}: {
  t: Dictionary;
  locale: Locale;
  ready: boolean;
  onPick: () => void;
}) {
  const [lead, tail] = t.headline.split(String(YEAR));
  const cards = [
    ['flash', t.templateFlash],
    ['polaroid', t.templatePolaroid],
    ['film', t.templateFilm],
    ['grid', t.templateGrid],
    ['months', t.templateMonths],
  ] as const;
  const steps = [
    ['image', t.stepPick],
    ['play', t.stepPreview],
    ['save', t.stepSave],
  ] as const;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <InAppBanner t={t} />
      <header className="flex items-center justify-between px-4 pt-4">
        <p className="flex items-center gap-2 text-[17px] font-bold tracking-tight">
          <Mark />
          {BRAND}
        </p>
        <LanguageSwitch locale={locale} />
      </header>

      <h1 className="px-4 pt-4 text-[30px] tall:pt-6 leading-[1.22] font-extrabold tracking-tight text-balance whitespace-pre-line">
        {lead}
        <span className="text-accent">{YEAR}</span>
        {tail}
      </h1>
      <p className="flex items-center gap-2 px-4 pt-4 text-[15px] text-neutral-400">
        {t.free}
        <span aria-hidden="true">·</span>
        {t.noSignup}
        <span aria-hidden="true">·</span>
        <span className="flex items-center gap-1">
          <Icon name="lock" className="size-4" />
          {t.noUpload}
        </span>
      </p>

      <div className="flex items-baseline justify-between px-4 pt-4 tall:pt-6">
        <h2 className="text-[15px] font-bold">{t.templatesHeading}</h2>
        <span className="text-[13px] text-neutral-400">{t.swipeMore}</span>
      </div>
      <ul className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none]">
        {cards.map(([kind, name]) => (
          <li key={kind} className="art-card shrink-0">
            <div aria-hidden="true" className="overflow-hidden rounded-xl outline-1 -outline-offset-1 outline-black/10">
              <Art kind={kind} t={t} />
            </div>
            <p className="pt-2 text-sm font-semibold">{name}</p>
          </li>
        ))}
      </ul>

      <ol className="grid grid-cols-3 px-4 pt-5 pb-4 text-[13px] text-neutral-700">
        {steps.map(([icon, label]) => (
          <li key={icon} className="flex flex-col items-center gap-1.5">
            <Icon name={icon} />
            {label}
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 mt-auto bg-white px-4 pt-2 pb-1">
        <button
          type="button"
          disabled={!ready}
          onClick={onPick}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-black text-base font-semibold text-white transition-transform active:scale-[0.96]"
        >
          <Icon name="image" className="size-5" />
          {t.pickFromAlbum}
        </button>
        <a
          href={`${LOCALE_PATH[locale].replace(/\/$/, '')}/licenses`}
          className="mx-auto block w-fit px-3 py-1.5 text-xs text-neutral-400 underline"
        >
          {t.licensesLink}
        </a>
      </div>
    </div>
  );
}
