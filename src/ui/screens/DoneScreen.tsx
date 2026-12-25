import { useMemo, useRef, useState } from 'react';
import { type Dictionary, fill } from '../../i18n';
import { detectInApp } from '../../platform/env';
import { canShareVideo, type ShareOutcome, shareVideo, VIDEO_FILE_NAME, videoFile } from '../../platform/share';
import type { Result } from '../editor-state';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';

const PILL = 'mx-4 mt-3 flex h-13 items-center justify-center gap-2 rounded-full text-base font-semibold active:scale-[0.96]';
const BLACK = `${PILL} bg-black text-white`;
const OUTLINE = `${PILL} text-black ring-1 ring-neutral-300 ring-inset`;

export default function DoneScreen({
  t,
  result,
  notice,
  onBack,
  onStartOver,
}: {
  t: Dictionary;
  result: Result;
  /** Why the video was not kept in history. */
  notice: string | null;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const sharing = useRef(false);
  const file = useMemo(() => videoFile(result.blob), [result.blob]);
  const [canShare] = useState(() => canShareVideo(file));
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
    <div className="fixed inset-0 flex justify-center bg-black text-white">
      {/* Scrolls where the banner leaves too little room. */}
      <div className="flex w-full max-w-md flex-col overflow-y-auto">
        <div className="flex h-12 shrink-0 items-center justify-between px-2 text-[15px] font-semibold">
          <button type="button" onClick={onBack} className="flex h-11 items-center gap-0.5 px-2">
            <Icon name="chevronLeft" className="size-5.5" />
            {t.backToEdit}
          </button>
          <button type="button" onClick={onStartOver} className="h-11 px-2">
            {t.startOver}
          </button>
        </div>

        <div className="flex min-h-32 flex-1 justify-center py-3">
          <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-[14px] bg-neutral-900">
            <video
              ref={video}
              src={result.url}
              autoPlay
              muted
              loop
              playsInline
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onClick={() => video.current?.pause()}
              className="size-full object-cover"
            />
            {!playing && (
              <button
                type="button"
                aria-label={t.play}
                onClick={() => void video.current?.play()}
                className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-black/40"
              >
                <Icon name="play" className="size-6 fill-current" />
              </button>
            )}
          </div>
        </div>

        <section className="flex shrink-0 flex-col rounded-t-2xl bg-white pb-6 text-black">
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-neutral-300" />
          <div className="flex items-center justify-between px-4 pt-3">
            <h1 className="flex items-center gap-2 text-[19px] font-extrabold">
              <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-accent text-white">
                <svg viewBox="0 0 24 24" className="size-3.5 fill-none stroke-current stroke-3">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              {t.videoReady}
            </h1>
            <span className="text-[13px] text-neutral-400 tabular-nums">
              {fill(t.quality, Math.round(result.seconds))}
            </span>
          </div>
          {notice && (
            <p
              role="alert"
              data-testid="history-notice"
              className="mx-4 mt-3 rounded-xl bg-fill px-3 py-2.5 text-[13px] leading-relaxed text-neutral-700"
            >
              {notice}
            </p>
          )}
          {/* Saving often fails inside another app, so the way out is said here too. */}
          <InAppBanner t={t} canStay={false} note={t.inAppDoneNote} />
          {canShare && (
            <button type="button" onClick={share} className={downloadFirst ? OUTLINE : BLACK}>
              <Icon name="share" className="size-5" />
              {t.saveToAlbum}
            </button>
          )}
          <a
            href={result.url}
            download={VIDEO_FILE_NAME}
            data-primary={downloadFirst}
            className={downloadFirst ? BLACK : OUTLINE}
          >
            <Icon name="save" className="size-5" />
            {t.downloadFile}
          </a>
          <p role="status" className="px-4 pt-2 text-center text-[13px] text-neutral-500 empty:hidden">
            {outcome === 'shared' && t.shared}
            {outcome === 'failed' && (inApp ? t.inAppShareFailed : t.shareFailed)}
          </p>
          <p className="flex items-center gap-2 px-4 pt-3 text-[13.5px] text-neutral-700">
            <Icon name="music" className="size-4.5" />
            {t.musicTip}
          </p>
        </section>
      </div>
    </div>
  );
}
