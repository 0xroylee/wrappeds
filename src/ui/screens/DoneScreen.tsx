import { useMemo, useRef, useState } from 'react';
import { DOMAIN } from '../../config/brand';
import { type Dictionary, fill } from '../../i18n';
import { detectInApp, isIos } from '../../platform/env';
import {
  canShareVideo,
  type ShareOutcome,
  shareLink,
  shareVideo,
  VIDEO_FILE_NAME,
  videoFile,
} from '../../platform/share';
import type { Result } from '../editor-state';
import Icon from '../Icon';
import InAppBanner from '../InAppBanner';

const BUTTON =
  'mx-4 mt-2 flex h-11 shrink-0 items-center justify-center gap-2 px-4 text-[15px] font-semibold transition-opacity duration-150 ease-out active:opacity-70 motion-reduce:transition-none desk:mx-auto desk:w-80';
/** The main way out: a white pill under the video, where the editor's make button was. */
const MAIN = `${BUTTON} rounded-full bg-white text-black hover:bg-[#e8e8e8]`;
const QUIET = `${BUTTON} rounded-lg bg-kit-surface text-kit-text hover:bg-kit-line`;
const TEXT_BUTTON = 'focus-inset h-11 rounded-lg px-2 transition-opacity duration-150 ease-out active:opacity-50 motion-reduce:transition-none';
const SMALL = 'px-4 text-center text-xs leading-4 text-kit-text-2';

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
  /** What the link row says once a tap had to do without the share sheet. */
  const [linkLabel, setLinkLabel] = useState<string | null>(null);
  const linking = useRef(false);
  const file = useMemo(() => videoFile(result.blob), [result.blob]);
  const [canShare] = useState(() => canShareVideo(file));
  // «儲存影片» is what the share sheet of an iPhone or iPad calls it. Elsewhere the menu may have no such item, so
  // there the share sheet is for sending the video, and downloading is how to save it.
  const [namesSaveItem] = useState(isIos);
  const [inApp] = useState(() => detectInApp(navigator.userAgent) !== null);
  // Downloading is the main action when saving through the share sheet is not on offer or did not work.
  const downloadFirst = !canShare || !namesSaveItem || outcome === 'failed';

  function share() {
    if (sharing.current) return;
    sharing.current = true;
    void shareVideo(file).then((next) => {
      sharing.current = false;
      setOutcome(next);
    });
  }

  function sendLink() {
    if (linking.current) return;
    linking.current = true;
    // The public home page in this page's language, whichever host served this one.
    const url = `https://${DOMAIN}${location.pathname}`;
    void shareLink(t.inviteText, url).then((next) => {
      linking.current = false;
      if (next === 'copied') setLinkLabel(t.copied);
      if (next === 'failed') setLinkLabel(url);
    });
  }

  const shareSheet = canShare && (
    <>
      <button type="button" onClick={share} className={downloadFirst ? QUIET : MAIN}>
        <Icon name="share" className="size-5" />
        {namesSaveItem ? t.saveToAlbum : t.sendVideo}
      </button>
      {/* UNVERIFIED: the share sheet's wording needs a check on a phone. */}
      {namesSaveItem && (
        <p data-testid="save-hint" className={`${SMALL} pt-1.5`}>
          {t.saveVideoHint}
        </p>
      )}
    </>
  );
  const download = (
    <a
      href={result.url}
      download={VIDEO_FILE_NAME}
      data-primary={downloadFirst}
      className={downloadFirst ? MAIN : QUIET}
    >
      <Icon name="save" className="size-5" />
      {t.downloadFile}
    </a>
  );

  return (
    <div className="fixed inset-0 flex justify-center bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] font-sans text-kit-text">
      {/* Scrolls where the banner leaves too little room. */}
      <div className="focus-inset flex w-full max-w-md flex-col overflow-y-auto">
        <div className="flex h-11 shrink-0 items-center justify-between px-2 text-sm font-semibold">
          <button type="button" onClick={onBack} className={`${TEXT_BUTTON} flex items-center gap-0.5`}>
            <Icon name="chevronLeft" className="size-5.5" />
            {t.backToEdit}
          </button>
          <button type="button" onClick={onStartOver} className={TEXT_BUTTON}>
            {t.startOver}
          </button>
        </div>

        <div className="flex min-h-32 flex-1 justify-center pb-3">
          <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-lg bg-kit-surface-2 text-white">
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
                className="absolute right-2 bottom-7 grid size-11 place-items-center rounded-full bg-black/50 transition-opacity duration-150 ease-out active:opacity-50 motion-reduce:transition-none"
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
                className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-black/40 transition-opacity duration-150 ease-out active:opacity-50 motion-reduce:transition-none"
              >
                <Icon name="play" filled className="size-6" />
              </button>
            )}
          </div>
        </div>

        <section className="flex shrink-0 flex-col pb-4">
          <div className="flex items-baseline justify-between gap-2.5 px-4 pb-1">
            <h1 className="text-[17px] leading-[22px] font-bold">{t.videoReady}</h1>
            <span className="text-sm leading-[18px] whitespace-nowrap text-kit-text-2 tabular-nums">
              {fill(t.quality, Math.round(result.seconds))}
            </span>
          </div>
          {notice && (
            <p role="alert" data-testid="history-notice" className="mx-4 mt-2 rounded-lg bg-kit-surface px-4 py-3 text-sm break-words">
              {notice}
            </p>
          )}
          {/* Saving often fails inside another app, so the way out is said here too. */}
          <InAppBanner t={t} canStay={false} note={t.inAppDoneNote} />
          {/* The main action comes first: saving through the share sheet on an iPhone or iPad, else the download. */}
          {namesSaveItem ? shareSheet : download}
          {namesSaveItem ? download : shareSheet}
          <p role="status" className={`${SMALL} pt-2 empty:hidden`}>
            {outcome === 'shared' && t.shared}
            {outcome === 'failed' && (inApp ? t.inAppShareFailed : t.shareFailed)}
          </p>
          {/* Words that act are blue. */}
          <button
            type="button"
            onClick={sendLink}
            className="mx-auto mt-1 min-h-11 shrink-0 rounded-lg px-4 text-sm font-semibold break-all text-kit-blue transition-opacity duration-150 ease-out select-all hover:text-kit-blue-hi active:opacity-50 motion-reduce:transition-none"
          >
            {linkLabel ?? t.sendLink}
          </button>
          <p className={`${SMALL} flex items-center justify-center gap-1.5`}>
            <Icon name="music" className="size-3.5 shrink-0" />
            {soundtrack ? t.musicIncluded : t.musicTip}
          </p>
        </section>
      </div>
    </div>
  );
}
