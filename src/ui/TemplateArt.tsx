import { YEAR } from '../config/brand';
import type { Dictionary } from '../i18n';
import type { TemplateId } from '../templates/contract';

/** Where the circle of the editor's picker cuts each drawing: how far down, and the same in the words' units. */
const CIRCLE: Record<TemplateId, { at: string; top: number }> = {
  flash: { at: '99%', top: 56 },
  polaroid: { at: '50%', top: 30 },
  film: { at: '50%', top: 30 },
  grid: { at: '39%', top: 24 },
  months: { at: '27%', top: 18 },
  nest: { at: '50%', top: 30 },
  pairs: { at: '50%', top: 30 },
  pile: { at: '50%', top: 30 },
  rollover: { at: '50%', top: 30 },
  mosaic: { at: '50%', top: 30 },
  portal: { at: '50%', top: 30 },
  sticker: { at: '50%', top: 30 },
};

/**
 * The drawing of a template: the crayon picture, with its words set on top in the page's language. The words'
 * coordinates are the mock's, a 120 × 180 box.
 */
export default function TemplateArt({
  kind,
  t,
  circle,
  lazy,
}: {
  kind: TemplateId;
  t: Dictionary;
  circle?: boolean;
  lazy?: boolean;
}) {
  return (
    <span className="art">
      {/* oxlint-disable-next-line nextjs/no-img-element -- static export: there is no image optimiser to serve next/image */}
      <img
        src={`/art/tpl-${kind}.webp`}
        alt=""
        width={118}
        height={170}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
        style={circle ? { objectPosition: `50% ${CIRCLE[kind].at}` } : undefined}
      />
      <svg
        aria-hidden="true"
        viewBox={circle ? `0 ${CIRCLE[kind].top} 120 120` : '0 3.55 120 172.9'}
        preserveAspectRatio="xMidYMid slice"
      >
        {kind === 'flash' && (
          <>
            <text x="12" y="140" fontSize="50" className="fill-cream font-serif italic">
              {YEAR}
            </text>
            <text x="13" y="159" fontSize="11" className="fill-cream/85 font-hand">
              {t.videoSubtitle}
            </text>
          </>
        )}
        {kind === 'rollover' && (
          <>
            <text x="78" y="104" fontSize="36" textAnchor="end" className="fill-cream font-sans font-black">
              {String(YEAR).slice(0, -1)}
            </text>
            <text x="79" y="88" fontSize="36" className="fill-cream/45 font-sans font-black">
              {String(YEAR).slice(-1)}
            </text>
            <text x="79" y="120" fontSize="36" className="fill-cream font-sans font-black">
              {String(YEAR + 1).slice(-1)}
            </text>
          </>
        )}
        {kind === 'portal' && (
          <text x="60" y="99" textAnchor="middle" fontSize="23" className="fill-cream font-sans font-black">
            {YEAR}
          </text>
        )}
        {kind === 'months' && (
          <>
            <text x="14" y="50" fontSize="28" className="fill-ink font-hand">
              {t.monthNames.split(' ')[0]}
            </text>
            <text x="66" y="48" fontSize="22" className="fill-[#d9534f] font-serif italic">
              Jan
            </text>
          </>
        )}
      </svg>
    </span>
  );
}
