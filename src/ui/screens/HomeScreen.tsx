import { type ReactNode, useEffect, useRef, useState } from 'react';
import { BRAND, SOURCE_URL, YEAR } from '../../config/brand';
import { type Dictionary, LOCALE_PATH, type Locale } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { offered } from '../../templates/registry';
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
    { id: 'en', href: '/en', label: 'EN' },
  ] as const;
  return (
    <nav aria-label={t.language} className="flex rounded-full border border-cream/32 bg-[rgb(10_30_30/0.25)] p-0.75">
      {options.map(({ id, href, label }) => (
        <a
          key={id}
          href={href}
          lang={id}
          aria-current={id === locale ? 'page' : undefined}
          className="relative grid h-9 w-11 place-items-center rounded-full font-hand text-[15px] text-cream/86 after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-cream/16 aria-[current=page]:bg-cream aria-[current=page]:text-ink aria-[current=page]:hover:bg-cream-hi"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

const FOOTER_LINK =
  'focus-inset flex h-11 items-center rounded-lg px-6 text-[13px] text-cream/88 underline decoration-cream/45 underline-offset-3 hover:decoration-cream desk:h-10';

/** The photo count the card durations are shown for: one a month. */
const SAMPLE_PHOTOS = 12;

const clock = (seconds: number) => `0:${String(Math.round(seconds)).padStart(2, '0')}`;

/** The row the cards and their heading share: wider than the column on a tablet, its own place on the wide page. */
const CARD_ROW =
  'tablet:w-[min(100vw,calc(var(--card)*7+112px))] tablet:self-center desk:order-3 desk:mx-auto desk:w-[calc(var(--card)*7+120px)]';

/**
 * Whether the page's content reaches under the sticky pick button: the marker at the content's end is then below the
 * button's top, which is 72px above the foot of the window (`bottom-4` and `h-14`). A button that floats over the
 * empty room above the flowers covers nothing.
 */
function useCovering() {
  const marker = useRef<HTMLDivElement>(null);
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    const node = marker.current!;
    const observer = new IntersectionObserver(
      (entries) => {
        const { isIntersecting, boundingClientRect } = entries.at(-1)!;
        setCovering(!isIntersecting && boundingClientRect.top > 0);
      },
      { rootMargin: '0px 0px -72px' },
    );
    // An observer reports only a change, and a resize can take the marker from where it does not count (no box on the
    // wide page, or scrolled past) to below the button with no change in between. So it is asked afresh: a turned
    // tablet, a zoom, a resized window.
    const askAfresh = () => {
      observer.unobserve(node);
      observer.observe(node);
    };
    observer.observe(node);
    addEventListener('resize', askAfresh);
    return () => {
      removeEventListener('resize', askAfresh);
      observer.disconnect();
    };
  }, []);
  return [marker, covering] as const;
}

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
  /** With a template where a card was tapped. */
  onPick: (templateId?: TemplateId) => void;
  /** The videos made before. With any, their list takes the place of the introduction. */
  history: ReactNode;
  notice: string | null;
}) {
  const [contentEnd, covering] = useCovering();
  const steps = [
    ['pick', t.stepPick],
    ['preview', t.stepPreview],
    ['save', t.stepSave],
  ] as const;

  return (
    <DuskPage
      className="desk:max-w-none"
      footer={
        <>
          <a href={`${LOCALE_PATH[locale].replace(/\/$/, '')}/licenses`} className={FOOTER_LINK}>
            {t.licensesLink}
          </a>
          <a href={SOURCE_URL} target="_blank" rel="noopener" className={FOOTER_LINK}>
            {t.sourceLink}
          </a>
        </>
      }
    >
      <InAppBanner t={t} />
      {/* The wide page's own stars and moon. Lazy and hidden, so a phone does not load them. */}
      <Art name="desk-stars" width={1440} height={360} className="absolute top-10 left-1/2 -z-10 hidden max-w-none -translate-x-1/2 desk:block" />

      <header className="flex h-13 items-center justify-between px-5 tall:h-14 desk:h-20 desk:px-16 short-desk:h-16">
        <p className="flex items-center gap-2 font-serif text-[27px] italic desk:text-[30px]">
          <Art name="logo" width={28} height={28} lazy={false} />
          {BRAND}
        </p>
        <LanguageSwitch t={t} locale={locale} />
      </header>

      {/* A tall tablet has room to spare: a share of it goes above the headline. */}
      {!history && <div aria-hidden="true" className="hidden tablet-tall:block tablet-tall:flex-[0.4]" />}

      <div className="relative mt-2.5 tall:mt-4 desk:mt-15.5 short-desk:mt-4">
        {/* Lazy and hidden on the wide page, so it does not load there. */}
        <Art name="stars" width={390} height={263} className="absolute -top-21 tall:-top-18 left-1/2 -z-10 max-w-none -translate-x-1/2 desk:hidden" />
        {/* The English line of facts is the longest: there the moon stands nearer the edge, and on a phone higher, clear of it. */}
        <picture>
          <source media={DESK} srcSet="/art/desk-moon.webp" width={190} height={190} />
          <Art
            name="moon"
            width={100}
            height={100}
            lazy={false}
            className="absolute top-11 -right-2.5 [&:lang(en)]:-right-8 max-[641px]:[&:lang(en)]:top-2 tall:top-17 -z-10 max-[340px]:hidden desk:-top-10 desk:right-auto desk:left-[min(calc(50%+447px),calc(100%-190px))] desk:size-47.5"
          />
        </picture>
        <h1 className="text-center font-hand text-[34px] leading-[1.24] font-medium tracking-[0.02em] tall:text-[38px] tablet-tall:text-[54px] desk:text-[clamp(48px,4.7vw,68px)] desk:leading-[1.2] short-desk:text-[clamp(44px,min(4.7vw,8vh),68px)]">
          {t.headlineBefore}
          <span className="year">
            {YEAR}
            <Art name="year-deco" width={118} height={71} lazy={false} />
          </span>
          {t.headlineAfter}
          {/* Two lines, except on the wide page. */}
          <br className="desk:hidden" />
          {t.headlineRest}
        </h1>
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-sm leading-5 text-cream/86 tall:mt-3 tablet-tall:mt-5 tablet-tall:text-base desk:mt-4 desk:text-base">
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

      <div hidden={!!history} className={`mt-4 flex items-baseline justify-between px-5 tall:mt-5.5 tablet-tall:mt-10 desk:mt-7.5 desk:px-0 short-desk:mt-4 ${CARD_ROW}`}>
        <h2 className="font-hand text-lg leading-6.5">
          <span className="font-serif text-[21px]">{offered.length}</span> {t.templatesUnit}
        </h2>
        <span className="text-[13px] text-cream/80">
          <span className="tablet:hidden desk:hidden">{t.swipeMore}</span>
          <span className="hidden desk:inline">{t.desktopHint}</span>
        </span>
      </div>
      <ul
        hidden={!!history}
        className={`focus-inset mt-1 -mb-1 flex shrink-0 gap-3 overflow-x-auto px-5 pt-3 pb-2 [scrollbar-width:none] desk:justify-between desk:gap-5 desk:overflow-visible desk:px-0 ${CARD_ROW}`}
      >
        {offered.map(({ id, durationFor, soundtrack }, i) => (
          <li key={id} data-testid="template-card" className="template-card shrink-0">
            {/* Opens the picker, and the editor then starts with this template. */}
            <button
              type="button"
              disabled={!ready}
              aria-label={t.cardPick.replace('{name}', templateName(t, id))}
              onClick={() => onPick(id)}
              className="group block w-full rounded-lg text-left"
            >
              {/* The button stays put and what it holds moves: a hit area that lifts would leave a pointer on its
                  bottom edge behind, drop back, and lift again. */}
              <span className="block ease-out motion-safe:transition-[translate,scale] motion-safe:duration-150 group-enabled:group-hover:-translate-y-1 motion-safe:group-enabled:group-active:scale-[0.96]">
                <span className="template-thumb block">
                  <span aria-hidden="true" className="block size-full rounded-[5px]">
                    <TemplateArt kind={id} t={t} lazy={i > 2} />
                  </span>
                  {soundtrack && (
                    <span className="absolute inset-x-0 bottom-0 rounded-b-[5px] bg-black/70 py-1 text-center text-[11px] font-medium text-white tablet:max-[710px]:text-[10px] tablet:max-[710px]:tracking-tight">
                      {t.photoAndVideo}
                    </span>
                  )}
                  <Art name="corners" width={128} height={180} lazy={false} className="corners" />
                  <span className="absolute top-1.75 right-1.75 flex h-5 items-center rounded-full bg-[rgb(18_16_26/0.72)] px-1.75 text-[11.5px] font-semibold tabular-nums">
                    {clock(durationFor(SAMPLE_PHOTOS))}
                  </span>
                </span>
                <span className="card-name mt-2.25 block font-hand text-base desk:[text-shadow:0_1px_3px_rgb(20_10_40/0.9)]">
                  {templateName(t, id)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <ol
        hidden={!!history}
        className="mt-3 grid grid-cols-3 text-sm leading-4.5 tabular-nums tall:mt-5 tablet-tall:mt-10 tablet-tall:text-base desk:order-2 desk:mt-7.5 desk:flex desk:justify-center desk:gap-3.5 desk:text-[15px] short-desk:mt-4"
      >
        {steps.map(([icon, label]) => (
          <li key={icon} className="step flex flex-col items-center gap-1.5 [&:lang(en)]:px-1 [&:lang(en)]:text-center desk:flex-row desk:gap-2">
            <StepIcon name={icon} />
            {label}
          </li>
        ))}
      </ol>

      <div ref={contentEnd} aria-hidden="true" className="desk:hidden" />

      {/* At least the flowers' height, less the button and its margin, so no words end up among them. On the wide
          page, as high as the horizon's glow, so the card names stay above it. */}
      <div aria-hidden="true" className="min-h-8 flex-1 tall:min-h-25 desk:order-4 desk:min-h-[calc(var(--horizon)*130px)]" />

      {/* Sticky, so a long list never takes the button out of reach. The box itself lets taps through to the page. */}
      <div className="pick-bar pointer-events-none sticky bottom-4 z-20 flex justify-center desk:static desk:order-1 desk:mt-7.5 short-desk:mt-4">
        {/* While the page's content is under the button, it fades out there, as under a bottom bar. The fade starts at
            the button's top, so nothing above the bar is dimmed, and is solid from 16px down past the foot of the
            window. */}
        <div
          aria-hidden="true"
          data-testid="pick-backdrop"
          className={`absolute top-0 -bottom-5 left-1/2 w-[calc(100vw+4px)] -translate-x-1/2 bg-[linear-gradient(transparent,var(--color-navy)_16px)] desk:hidden ${covering ? '' : 'invisible'}`}
        >
          {/* The solid part takes taps: a near miss beside the button must not reach a row or a card it hides. The
              fade above it lets them through, to what still shows there. */}
          <div className="pointer-events-auto absolute inset-x-0 top-4 bottom-0" />
        </div>
        <button
          type="button"
          data-return="pick"
          disabled={!ready}
          onClick={() => onPick()}
          className="pointer-events-auto relative flex h-14 min-w-63 scroll-mb-[-5rem] items-center justify-center gap-2.25 rounded-2xl bg-cream px-7 text-[17px] font-semibold tracking-[0.02em] text-ink shadow-[0_12px_26px_rgb(50_20_45/0.38),inset_0_-2px_0_rgb(60_40_20/0.08)] transition-transform enabled:hover:bg-cream-hi active:scale-[0.96] desk:h-14.5 desk:min-w-65 desk:text-lg"
        >
          <Icon name="image" className="size-5.25" />
          {t.pickFromAlbum}
        </button>
      </div>
      {/* The room kept under the button. A spacer, so that the sticky box is the button's own. */}
      <div aria-hidden="true" className="h-6 shrink-0 tall:h-13.5 desk:hidden" />
    </DuskPage>
  );
}
