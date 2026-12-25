import { WATERMARK_TEXT } from '../../config/brand';
import type { Dictionary } from '../../i18n';

/** A still cover in place of the video preview. */
export default function CoverPreview({ t, src }: { t: Dictionary; src: string }) {
  return (
    <>
      <img src={src} alt="" className="size-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-b from-black/40 via-transparent to-black/60" />
      <div className="absolute bottom-10 left-4">
        <p className="font-display text-3xl">{t.videoTitle}</p>
        <p className="text-[13px] text-white/80">{t.videoSubtitle}</p>
      </div>
      <p className="absolute right-3 bottom-3 text-[10px] font-semibold text-white/75">{WATERMARK_TEXT}</p>
    </>
  );
}
