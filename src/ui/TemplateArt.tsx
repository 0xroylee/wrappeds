import { YEAR } from '../config/brand';
import type { Dictionary } from '../i18n';
import type { TemplateId } from '../templates/contract';

const ph = (hue: number) => <span className="ph" style={{ '--h': hue } as React.CSSProperties} />;

/** Drawings of the five templates, in a 104×185 box. */
export default function TemplateArt({ kind, t }: { kind: TemplateId; t: Dictionary }) {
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
