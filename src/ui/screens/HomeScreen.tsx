import type { ReactNode } from 'react';
import { BRAND, YEAR } from '../../config/brand';
import { type Dictionary, LOCALE_PATH, type Locale } from '../../i18n';
import { templates } from '../../templates/registry';
import DuskPage, { Art, DESK } from '../Dusk';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';
import StepIcon from '../StepIcon';
import TemplateArt from '../TemplateArt';
import { templateName } from '../template-names';

function LanguageSwitch({ t, locale }: { t: Dictionary; locale: Locale }) {
  const options = [
    { id: 'zh-Hant', href: '/', label: '繁' },
    { id: 'zh-Hans', href: '/zh-cn', label: '简' },
  ] as const;
  return (
    <nav aria-label={t.language} className="flex rounded-full border border-cream/32 bg-[rgb(10_30_30/0.25)] p-0.75">
      {options.map(({ id, href, label }) => (
        <a
          key={id}
          href={href}
          lang={id}
          aria-current={id === locale ? 'page' : undefined}
          className="relative grid h-9 w-11 place-items-center rounded-full font-hand text-[15px] text-cream/86 after:absolute after:inset-x-0 after:-inset-y-1 aria-[current=page]:bg-cream aria-[current=page]:text-ink"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

/** The photo count the card durations are shown for: one a month. */
const SAMPLE_PHOTOS = 12;

const clock = (seconds: number) => `0:${String(Math.round(seconds)).padStart(2, '0')}`;

/** The row the cards and their heading share on the wide page. */
const CARD_ROW = 'desk:order-3 desk:mx-auto desk:w-195';

export default function HomeScreen({
  t,
  locale,
  ready,
  onPick,
  history,
  notice,
}: {
  t: Dictionary;
  locale: Locale;
  ready: boolean;
  onPick: () => void;
  /** The videos made before. With any, their list takes the place of the introduction. */
  history: ReactNode;
  notice: string | null;
}) {
  const [lead, tail = ''] = t.headline.split(String(YEAR));
  // The headline breaks after the comma, except on the wide page.
  const [comma, rest] = tail.split('\n');
  const [, count, kinds] = /^(\d+)\s*(.*)$/.exec(t.templatesHeading)!;
  const steps = [
    ['pick', t.stepPick],
    ['preview', t.stepPreview],
    ['save', t.stepSave],
  ] as const;

  return (
    <DuskPage
      className="desk:max-w-none"
      footer={
        <a
          href={`${LOCALE_PATH[locale].replace(/\/$/, '')}/licenses`}
          className="flex h-11 items-center px-6 text-[13px] text-cream/88 underline decoration-cream/45 underline-offset-3"
        >
          {t.licensesLink}
        </a>
      }
    >
      <InAppBanner t={t} />
      {/* The wide page's own stars and moon. Lazy and hidden, so a phone does not load them. */}
      <Art name="desk-stars" width={1440} height={360} className="absolute top-10 left-1/2 -z-10 hidden max-w-none -translate-x-1/2 desk:block" />

      <header className="flex h-13 items-center justify-between px-5 tall:h-14 desk:h-20 desk:px-16">
        <p className="flex items-center gap-2 font-serif text-[27px] italic desk:text-[30px]">
          <Art name="logo" width={28} height={28} lazy={false} />
          {BRAND}
        </p>
        <LanguageSwitch t={t} locale={locale} />
      </header>

      <div className="relative mt-2.5 tall:mt-4 desk:mt-15.5">
        {/* Lazy and hidden on the wide page, so it does not load there. */}
        <Art name="stars" width={390} height={263} className="absolute -top-18 left-1/2 -z-10 max-w-none -translate-x-1/2 desk:hidden" />
        <picture>
          <source media={DESK} srcSet="/art/desk-moon.webp" width={190} height={190} />
          <Art
            name="moon"
            width={100}
            height={100}
            lazy={false}
            className="absolute top-11 -right-2.5 tall:top-17 -z-10 max-[340px]:hidden desk:-top-10 desk:right-auto desk:left-[min(calc(50%+447px),calc(100%-190px))] desk:size-47.5"
          />
        </picture>
        <h1 className="text-center font-hand text-[34px] leading-[1.24] font-medium tracking-[0.02em] tall:text-[38px] desk:text-[clamp(48px,4.7vw,68px)] desk:leading-[1.2]">
          {lead}
          <span className="year">
            {YEAR}
            <Art name="year-deco" width={118} height={71} lazy={false} />
          </span>
          {comma}
          <br className="desk:hidden" />
          {rest}
        </h1>
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-sm leading-5 text-cream/86 tall:mt-3 desk:mt-4 desk:text-base">
          {t.free}
          <span aria-hidden="true" className="opacity-60">·</span>
          {t.noSignup}
          <span aria-hidden="true" className="opacity-60">·</span>
          <span className="flex items-center gap-1.5">
            <Icon name="lock" className="size-3.5 desk:size-4" />
            {t.noUpload}
          </span>
        </p>
      </div>

      {history && <div className="desk:order-3 desk:mx-auto desk:w-120">{history}</div>}
      {notice && (
        <p
          role="alert"
          data-testid="history-notice"
          className="mx-5 mt-4 rounded-2xl bg-cream px-4 py-3 text-[13px] leading-relaxed text-ink desk:order-3 desk:mx-auto desk:w-110"
        >
          {notice}
        </p>
      )}

      <div hidden={!!history} className={`mt-4 flex items-baseline justify-between px-5 tall:mt-5.5 desk:mt-7.5 desk:px-0 ${CARD_ROW}`}>
        <h2 className="font-hand text-lg leading-6.5">
          <span className="font-serif text-[21px]">{count}</span> {kinds}
        </h2>
        <span className="text-[13px] text-cream/80">
          <span className="desk:hidden">{t.swipeMore}</span>
          <span className="hidden desk:inline">{t.desktopHint}</span>
        </span>
      </div>
      <ul
        hidden={!!history}
        className={`mt-1 flex shrink-0 gap-3 overflow-x-auto px-5 pt-3 pb-1 [scrollbar-width:none] desk:justify-between desk:gap-5 desk:overflow-visible desk:px-0 ${CARD_ROW}`}
      >
        {Object.values(templates).map(({ id, durationFor }, i) => (
          <li key={id} data-testid="template-card" className="template-card shrink-0">
            <div className="template-thumb">
              <div aria-hidden="true" className="size-full rounded-[5px]">
                <TemplateArt kind={id} t={t} lazy={i > 2} />
              </div>
              <Art name="corners" width={128} height={180} lazy={false} className="corners" />
              <span className="absolute top-1.75 right-1.75 flex h-5 items-center gap-0.75 rounded-full bg-[rgb(18_16_26/0.72)] pr-1.75 pl-1.5 text-[11.5px] font-semibold tabular-nums">
                <Icon name="play" className="size-2 fill-current" />
                {clock(durationFor(SAMPLE_PHOTOS))}
              </span>
            </div>
            <p className="mt-2.25 font-hand text-base desk:[text-shadow:0_1px_3px_rgb(20_10_40/0.9)]">{templateName(t, id)}</p>
          </li>
        ))}
      </ul>

      <ol
        hidden={!!history}
        className="mt-3 grid grid-cols-3 text-sm leading-4.5 tabular-nums tall:mt-5 desk:order-2 desk:mt-7.5 desk:flex desk:justify-center desk:gap-3.5 desk:text-[15px]"
      >
        {steps.map(([icon, label]) => (
          <li key={icon} className="step flex flex-col items-center gap-1.5 desk:flex-row desk:gap-2">
            <StepIcon name={icon} />
            {label}
          </li>
        ))}
      </ol>

      {/* At least the flowers' height, less the button and its margin, so no words end up among them. */}
      <div aria-hidden="true" className="min-h-8 flex-1 tall:min-h-22 desk:order-4 desk:min-h-14" />

      {/* Sticky, so a long list never takes the button out of reach. */}
      <div className="sticky bottom-4 z-20 mb-6 flex justify-center tall:mb-13.5 desk:static desk:order-1 desk:mt-7.5 desk:mb-0">
        <button
          type="button"
          disabled={!ready}
          onClick={onPick}
          className="flex h-14 min-w-63 items-center justify-center gap-2.25 rounded-2xl bg-cream px-7 text-[17px] font-semibold tracking-[0.02em] text-ink shadow-[0_12px_26px_rgb(50_20_45/0.38),inset_0_-2px_0_rgb(60_40_20/0.08)] transition-transform active:scale-[0.96] desk:h-14.5 desk:min-w-65 desk:text-lg"
        >
          <Icon name="image" className="size-5.25" />
          {t.pickFromAlbum}
        </button>
      </div>
    </DuskPage>
  );
}
