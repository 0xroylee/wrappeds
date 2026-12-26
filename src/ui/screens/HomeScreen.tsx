import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BRAND, SOURCE_URL, YEAR } from '../../config/brand';
import { SAMPLES } from '../../config/samples';
import { type Dictionary, LOCALE_PATH, type Locale } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { offered } from '../../templates/registry';
import { Art } from '../Dusk';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';
import { templateName } from '../template-names';
import StoryViewer from './StoryViewer';
import TemplatePreview from './TemplatePreview';

function LanguageSwitch({ t, locale }: { t: Dictionary; locale: Locale }) {
  const options = [
    { id: 'zh-Hant', href: '/', label: '繁' },
    { id: 'zh-Hans', href: '/zh-cn', label: '简' },
    { id: 'en', href: '/en', label: 'EN' },
  ] as const;
  return (
    <nav aria-label={t.language} className="flex shrink-0">
      {options.map(({ id, href, label }) => (
        <a
          key={id}
          href={href}
          lang={id}
          aria-current={id === locale ? 'page' : undefined}
          className="focus-inset grid size-11 place-items-center rounded-lg text-sm font-semibold text-kit-text-2 aria-[current=page]:text-kit-text"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

export default function HomeScreen({
  t, locale, ready, onPick, history, notice,
}: {
  t: Dictionary;
  locale: Locale;
  ready: boolean;
  onPick: (templateId?: TemplateId) => void;
  history: ReactNode;
  notice: string | null;
}) {
  const row = useRef<HTMLUListElement>(null);
  const restore = useRef<number>(null);
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set());
  const [nearest, setNearest] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [fine, setFine] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [story, setStory] = useState<{ start: number; origin: string } | null>(null);

  useEffect(() => {
    const list = row.current!;
    const cards = Array.from(list.children);
    const observer = new IntersectionObserver((entries) => {
      setNear((seen) => {
        const next = new Set(seen);
        for (const entry of entries) if (entry.isIntersecting) next.add(cards.indexOf(entry.target));
        return next.size === seen.size ? seen : next;
      });
    }, { root: list, rootMargin: '0px 200px' });
    cards.forEach((card) => observer.observe(card));

    const pointer = matchMedia('(hover: hover) and (pointer: fine)');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const updateMedia = () => {
      setFine(pointer.matches);
      setReduced(motion.matches);
    };
    updateMedia();
    pointer.addEventListener('change', updateMedia);
    motion.addEventListener('change', updateMedia);

    let timer: ReturnType<typeof setTimeout>;
    const updateNearest = () => {
      const left = list.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(list).paddingLeft);
      let best = Infinity;
      let index = 0;
      cards.forEach((card, i) => {
        const distance = Math.abs(card.getBoundingClientRect().left - left);
        if (distance >= best) return;
        best = distance;
        index = i;
      });
      setNearest(index);
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(updateNearest, 120);
    };
    updateNearest();
    list.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      observer.disconnect();
      pointer.removeEventListener('change', updateMedia);
      motion.removeEventListener('change', updateMedia);
      clearTimeout(timer);
      list.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useLayoutEffect(() => {
    if (story || restore.current === null) return;
    const card = row.current?.children[restore.current]?.querySelector('button');
    restore.current = null;
    card?.scrollIntoView({ inline: 'start', block: 'nearest' });
    card?.focus({ preventScroll: true });
  }, [story]);

  const playing = fine ? hovered : nearest;
  const footerLink = 'focus-inset rounded px-1 py-1 hover:text-kit-text';

  return (
    <div className="enter-screen bg-black font-sans text-kit-text">
      <div
        inert={!!story}
        style={{ '--kit-cards': offered.length } as CSSProperties}
        className="kit-home mx-auto flex min-h-dvh flex-col"
      >
        <InAppBanner t={t} />
        <header className="flex h-11 shrink-0 items-center justify-between pr-1 pl-4 desk:h-15 desk:px-10">
          <p className="font-serif text-[27px] leading-none italic desk:text-[30px]">{BRAND}</p>
          <LanguageSwitch t={t} locale={locale} />
        </header>
        <div className="px-4 pt-2.5 desk:px-10 desk:pt-7 desk:text-center">
          <h1 className="text-[22px] leading-[26px] font-bold text-balance break-words desk:text-[32px] desk:leading-[38px]">
            {t.headlineBefore}{YEAR}{t.headlineAfter}{t.headlineRest}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-[18px] text-kit-text-2 max-[360px]:flex-nowrap max-[360px]:gap-x-1.25 max-[360px]:text-xs max-[360px]:leading-4 desk:mt-2.5 desk:justify-center desk:text-[15px]">
            <span className="whitespace-nowrap">{t.free}</span><span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{t.noSignup}</span><span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><Icon name="lock" className="size-[13px]" />{t.noUpload}</span>
          </p>
        </div>

        {notice && (
          <p role="alert" data-testid="history-notice" className="mx-4 mt-4 rounded-lg bg-kit-surface px-4 py-3 text-sm break-words desk:mx-auto">
            {notice}
          </p>
        )}

        <ul ref={row} className="mt-3.5 flex shrink-0 snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] desk:mt-7 desk:justify-center desk:gap-3 desk:overflow-visible desk:px-10">
          {offered.map((tpl, index) => {
            const { id, soundtrack } = tpl;
            const name = templateName(t, id);
            const length = `0:${String(Math.round(tpl.durationFor(SAMPLES.length))).padStart(2, '0')}`;
            const mode = !near.has(index) ? 'off'
              : !reduced && !story && index === playing ? 'play' : 'still';
            return (
              <li key={id} data-testid="template-card" className="kit-card shrink-0 snap-start">
                <button
                  type="button"
                  aria-label={`${name} ${length}`}
                  onPointerEnter={() => { if (fine) setHovered(index); }}
                  onClick={(event) => {
                    const box = event.currentTarget.getBoundingClientRect();
                    setStory({ start: index, origin: `${box.left + box.width / 2}px ${box.top + box.height / 2}px` });
                  }}
                  className="focus-inset relative isolate block size-full overflow-hidden rounded-xl bg-kit-surface text-left text-white motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.98]"
                >
                  <Art name={`tpl-${id}`} width={360} height={640} lazy={index > 2} className="absolute inset-0 size-full object-cover" />
                  <TemplatePreview tpl={tpl} locale={locale} size="card" mode={mode} className="absolute inset-0 size-full object-cover" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[72px] bg-linear-to-b from-black/50 to-transparent" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(transparent_82%,rgb(0_0_0/0.4))] ring-1 ring-white/8 ring-inset" />
                  <span className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-[18px] font-semibold wrap-anywhere [text-shadow:0_1px_2px_#0007]">
                    {name}
                    {soundtrack && <small className="text-xs font-normal text-white/90">{t.photoAndVideo}</small>}
                  </span>
                  <span className="absolute bottom-2.5 left-3 flex items-center gap-1 text-[13px] leading-[18px] font-semibold tabular-nums [text-shadow:0_1px_2px_#0008]">
                    <Icon name="play" className="size-[13px]" />{length}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {history && <div className="desk:mx-auto desk:w-full desk:max-w-120">{history}</div>}
        <div aria-hidden="true" className="min-h-3 flex-1 desk:min-h-7 desk:flex-none" />
        <div className="pick-bar sticky bottom-0 z-10 flex justify-center bg-[linear-gradient(transparent,#000_12px)] px-4 py-2 desk:static desk:bg-none">
          <button
            type="button"
            data-return="pick"
            disabled={!ready}
            onClick={() => onPick()}
            className="h-11 w-full rounded-lg bg-kit-blue px-4 text-[15px] font-semibold text-white transition-[opacity,background-color] duration-150 enabled:hover:bg-kit-blue-hi enabled:active:opacity-70 disabled:opacity-30 desk:w-80"
          >
            {t.pickFromAlbum}
          </button>
        </div>
        <footer className="flex h-8 shrink-0 items-start justify-center gap-4 text-xs text-kit-text-2 desk:mt-5">
          <a href={`${LOCALE_PATH[locale].replace(/\/$/, '')}/licenses`} className={footerLink}>{t.licensesLink}</a>
          <a href={SOURCE_URL} target="_blank" rel="noopener" className={footerLink}>{t.sourceLink}</a>
        </footer>
      </div>
      {story && (
        <StoryViewer
          t={t}
          locale={locale}
          start={story.start}
          origin={story.origin}
          ready={ready}
          onPick={onPick}
          onClose={(at) => {
            restore.current = at;
            setStory(null);
          }}
        />
      )}
    </div>
  );
}
