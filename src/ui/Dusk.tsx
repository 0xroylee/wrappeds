import type { ReactNode } from 'react';

/** The media query of the wide page, the same as the `desk` variant in `globals.css`. */
export const DESK = '(min-width: 1024px)';

/** A drawing that only decorates: empty alternative text, never in the way of a tap. */
export function Art({
  name,
  width,
  height,
  className,
  lazy = true,
}: {
  name: string;
  width: number;
  height: number;
  className?: string;
  lazy?: boolean;
}) {
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- static export: there is no image optimiser to serve next/image
    <img
      src={`/art/${name}.webp`}
      alt=""
      width={width}
      height={height}
      loading={lazy ? 'lazy' : undefined}
      decoding="async"
      className={`pointer-events-none select-none ${className ?? ''}`}
    />
  );
}

/** The flowers and grass at the foot of a dusk page. The wide screen gets its own, larger drawings. */
function Meadow() {
  const picture = (side: 'left' | 'right') => (
    <picture>
      <source media={DESK} srcSet={`/art/desk-meadow-${side}.webp`} width={340} height={622} />
      <Art name={`meadow-${side}`} width={132} height={side === 'left' ? 198 : 208} className={side} />
    </picture>
  );
  return (
    <div aria-hidden="true" data-testid="meadow" className="meadow">
      {picture('left')}
      {picture('right')}
      <picture>
        <source media={DESK} srcSet="/art/desk-grass.webp" width={1920} height={122} />
        <Art name="grass" width={640} height={74} className="grass" />
      </picture>
    </div>
  );
}

/**
 * A full-height page under the evening sky. `className` shapes the column the content sits in; `footer` goes on
 * the strip of ground.
 */
export default function DuskPage({
  className = '',
  footer,
  children,
}: {
  className?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="enter-screen dusk">
      <div className="sky">
        <div className={`relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col ${className}`}>{children}</div>
        <Meadow />
      </div>
      <div className="ground flex h-12 items-center justify-center tall:h-14.5 tall:pb-4 desk:h-10.5 desk:pb-0">
        {footer}
      </div>
    </div>
  );
}
