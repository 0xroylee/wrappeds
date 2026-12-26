import { useMemo, useRef, useState } from 'react';
import { type Dictionary, fill } from '../../i18n';
import { detectInApp, isIos } from '../../platform/env';
import { canShareVideo, type ShareOutcome, shareVideo, VIDEO_FILE_NAME, videoFile } from '../../platform/share';
import { Art } from '../Dusk';
import type { Result } from '../editor-state';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';

const BUTTON = 'mx-5 mt-3 flex h-13 shrink-0 items-center justify-center gap-2.25 rounded-2xl text-base font-semibold active:scale-[0.96]';
const CREAM = `${BUTTON} bg-cream text-ink shadow-[0_10px_24px_rgb(0_0_0/0.3)] hover:bg-cream-hi`;
const OUTLINE = `${BUTTON} border-[1.5px] border-cream/55 text-cream hover:bg-cream/12`;

export default function DoneScreen({
  t,
  result,
  soundtrack,
  notice,
  onBack,
  onStartOver,
}: {
  t: Dictionary;
  result: Result;
  soundtrack: boolean;
  /** Why the video was not kept in history. */
  notice: string | null;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const sharing = useRef(false);
  const file = useMemo(() => videoFile(result.blob), [result.blob]);
  const [canShare] = useState(() => canShareVideo(file));
  // «儲存影片» is what the share sheet of an iPhone or iPad calls it. Elsewhere the menu may have no such item.
  const [namesSaveItem] = useState(isIos);
  const [inApp] = useState(() => detectInApp(navigator.userAgent) !== null);
  // Downloading is the main action when saving through the share sheet is not on offer or did not work.
  const downloadFirst = !canShare || outcome === 'failed';

  function share() {
    if (sharing.current) return;
    sharing.current = true;
    void shareVideo(file).then((next) => {
      sharing.current = false;
      setOutcome(next);
    });
  }

  return (
    <div className="dusk-editor fixed inset-0 flex justify-center">
      {/* Scrolls where the banner leaves too little room. */}
      <div className="focus-inset flex w-full max-w-md flex-col overflow-y-auto">
        <div className="flex h-12 shrink-0 items-center justify-between px-2 text-[15px] font-semibold">
          <button type="button" onClick={onBack} className="focus-inset flex h-11 items-center gap-0.5 rounded-xl px-2 hover:bg-cream/12">
            <Icon name="chevronLeft" className="size-5.5" />
            {t.backToEdit}
          </button>
          <button type="button" onClick={onStartOver} className="focus-inset h-11 rounded-xl px-2 hover:bg-cream/12">
            {t.startOver}
          </button>
        </div>

        <div className="flex min-h-32 flex-1 justify-center py-3">
          <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-[18px] bg-neutral-900 shadow-[0_20px_40px_rgb(0_0_0/0.5)]">
            <video
              ref={video}
              src={result.url}
              autoPlay
              muted={muted}
              loop
              playsInline
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onClick={() => video.current?.pause()}
              className="size-full cursor-pointer object-cover"
            />
            {soundtrack && (
              <button
                type="button"
                aria-label={muted ? t.listen : t.mute}
                className="absolute right-2 bottom-7 grid size-11 place-items-center rounded-full bg-black/50"
                onClick={() => {
                  const el = video.current!;
                  el.muted = !muted;
                  setMuted(el.muted);
                  if (!el.muted) void el.play().catch(() => setPlaying(false));
                }}
              >
                <Icon name={muted ? 'muted' : 'sound'} className="size-5" />
              </button>
            )}
            {!playing && (
              <button
                type="button"
                aria-label={t.play}
                onClick={() => void video.current?.play()}
                className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60"
              >
                <Icon name="play" filled className="size-6" />
              </button>
            )}
          </div>
        </div>

        {/* Clips the sheet while it rises, so the column does not scroll meanwhile. The room above is its shadow's. */}
        <div className="pointer-events-none -mt-10 shrink-0 overflow-clip pt-10">
          <section className="enter-sheet dusk-sheet pointer-events-auto relative isolate flex flex-col overflow-hidden rounded-t-[30px] pb-6 shadow-[0_-10px_40px_rgb(0_0_0/0.4)] tall:pb-16">
            <Art name="sheet-confetti" width={390} height={40} lazy={false} className="absolute top-0 left-1/2 -z-10 max-w-none -translate-x-1/2" />
            <Art name="sheet-flowers" width={72} height={56} className="absolute right-0 bottom-0 -z-10" />
            <div aria-hidden="true" className="mx-auto mt-3 h-1.25 w-10 shrink-0 rounded-full bg-cream/40" />
            <div className="flex items-center justify-between gap-2.5 px-5 pt-3 tall:pt-5.5 tall:pb-2.5">
              <h1 className="flex items-center gap-2.5 font-hand text-[26px] leading-tight font-medium">
                <Art name="check" width={34} height={34} lazy={false} />
                {t.videoReady}
              </h1>
              <span className="font-serif text-[21px] whitespace-nowrap text-cream/90 tabular-nums">
                {fill(t.quality, Math.round(result.seconds))}
              </span>
            </div>
            {notice && (
              <p
                role="alert"
                data-testid="history-notice"
                className="mx-5 mt-3 rounded-xl bg-cream px-3 py-2.5 text-[13px] leading-relaxed text-ink"
              >
                {notice}
              </p>
            )}
            {/* Saving often fails inside another app, so the way out is said here too. */}
            <InAppBanner t={t} canStay={false} note={t.inAppDoneNote} />
            {canShare && (
              <>
                <button type="button" onClick={share} className={downloadFirst ? OUTLINE : CREAM}>
                  <Icon name="share" className="size-5" />
                  {t.saveToAlbum}
                </button>
                {/* UNVERIFIED: the share sheet's wording needs a check on a phone. */}
                {namesSaveItem && (
                  <p data-testid="save-hint" className="px-5 pt-1.5 text-center text-[13px] leading-4.5 text-cream/90">
                    {t.saveVideoHint}
                  </p>
                )}
              </>
            )}
            <a
              href={result.url}
              download={VIDEO_FILE_NAME}
              data-primary={downloadFirst}
              className={downloadFirst ? CREAM : OUTLINE}
            >
              <Icon name="save" className="size-5" />
              {t.downloadFile}
            </a>
            <p role="status" className="px-5 pt-2 text-center text-[13px] text-cream/90 empty:hidden">
              {outcome === 'shared' && t.shared}
              {outcome === 'failed' && (inApp ? t.inAppShareFailed : t.shareFailed)}
            </p>
            <p className="flex items-center gap-1.75 px-5 pt-4 text-[13.5px] leading-4.5 text-cream/90">
              <Icon name="music" className="size-4" />
              {soundtrack ? t.musicIncluded : t.musicTip}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
