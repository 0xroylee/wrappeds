import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { SAMPLES } from '../../config/samples';
import type { Dictionary, Locale } from '../../i18n';
import type { TemplateId } from '../../templates/contract';
import { offered } from '../../templates/registry';
import { Art } from '../Dusk';
import Icon from '../Icon';
import { templateName } from '../template-names';
import TemplatePreview from './TemplatePreview';

type Direction = -1 | 1;
type Drag = {
  id: number;
  x: number;
  y: number;
  started: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  axis: 'x' | 'y' | 'none' | null;
  held: boolean;
  timer: ReturnType<typeof setTimeout>;
};

const wrap = (index: number) => (index + offered.length) % offered.length;
const clampTurn = (turn: number) => Math.max(-1, Math.min(1, turn));

export default function StoryViewer({
  t, locale, start, origin, ready, onPick, onClose,
}: {
  t: Dictionary;
  locale: Locale;
  start: number;
  origin: string;
  ready: boolean;
  onPick: (id: TemplateId) => void;
  onClose: (at: number) => void;
}) {
  const [at, setAt] = useState(start);
  const [incoming, setIncoming] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [closing, setClosing] = useState(false);
  const viewer = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<Drag>(null);
  const turn = useRef<{ amount: number; dir: Direction }>(null);
  const busy = useRef(false);
  const finished = useRef(false);
  const leaving = useRef(false);
  const restoreCloseFocus = useRef(true);
  const raf = useRef(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pullTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tpl = offered[at]!;
  const name = templateName(t, tpl.id);

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const face = (index: number) => stage.current?.querySelector<HTMLElement>(`[data-face="${index}"]`);

  function paintTurn() {
    const pose = turn.current;
    if (!pose || !stage.current) return;
    const { amount, dir } = pose;
    const width = stage.current.clientWidth;
    const front = face(at);
    const back = face(wrap(at + dir));
    if (front) {
      front.style.transformOrigin = dir > 0 ? '100% 50%' : '0% 50%';
      front.style.transform = `translateX(${-dir * amount * width}px) rotateY(${-dir * 90 * amount}deg)`;
      front.style.setProperty('--shade', String(amount * 0.5));
    }
    if (back) {
      back.style.transformOrigin = dir > 0 ? '0% 50%' : '100% 50%';
      back.style.transform = `translateX(${dir * (1 - amount) * width}px) rotateY(${dir * 90 * (1 - amount)}deg)`;
      back.style.setProperty('--shade', String((1 - amount) * 0.5));
    }
  }

  function place(value: number, dir: Direction) {
    if (turn.current?.dir !== dir) setIncoming(wrap(at + dir));
    turn.current = { amount: Math.abs(value), dir };
    paintTurn();
  }

  // The incoming face may have just mounted or swapped to the other side of the cube.
  useLayoutEffect(() => {
    paintTurn();
  });

  useLayoutEffect(() => {
    if (!restoreCloseFocus.current) return;
    restoreCloseFocus.current = false;
    closeButton.current?.focus({ preventScroll: true });
  }, [at]);

  useLayoutEffect(() => () => {
    cancelAnimationFrame(raf.current);
    clearTimeout(drag.current?.timer);
    clearTimeout(closeTimer.current);
    clearTimeout(pullTimer.current);
  }, []);

  function show(index: number) {
    const next = wrap(index === at && finished.current ? at + 1 : index);
    finished.current = false;
    restoreCloseFocus.current = next !== at && document.activeElement === closeButton.current;
    for (const pane of stage.current?.querySelectorAll<HTMLElement>('[data-face]') ?? []) {
      pane.style.transform = '';
      pane.style.transformOrigin = '';
      pane.style.removeProperty('--shade');
    }
    turn.current = null;
    busy.current = false;
    setIncoming(null);
    setAt(next);
    setPaused(false);
  }

  function close() {
    if (leaving.current) return;
    leaving.current = true;
    cancelAnimationFrame(raf.current);
    clearTimeout(drag.current?.timer);
    drag.current = null;
    if (reduced()) {
      onClose(at);
      return;
    }
    setClosing(true);
    closeTimer.current = setTimeout(() => onClose(at), 150);
  }

  function settle(from: number, target: number, dir: Direction, velocity = 0) {
    busy.current = true;
    place(from, dir);
    let x = from;
    let v = velocity;
    let then = performance.now();
    const stiffness = 260;
    const damping = 2 * Math.sqrt(stiffness);
    const step = (time: number) => {
      const dt = Math.min(32, time - then) / 1000;
      then = time;
      v += (stiffness * (target - x) - damping * v) * dt;
      x += v * dt;
      if (Math.abs(target - x) < 0.004 && Math.abs(v) < 0.05) {
        show(at + target);
        return;
      }
      place(dir * Math.max(0, Math.min(1, x * dir)), dir);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }

  function glide(dir: Direction) {
    if (busy.current || drag.current || leaving.current) return;
    if (reduced()) {
      show(at + dir);
      return;
    }
    setPaused(true);
    settle(0, dir, dir);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (busy.current || drag.current || leaving.current || (event.target as Element).closest('button') || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: x, clientY: y, timeStamp: started } = event;
    drag.current = {
      id: event.pointerId, x, y, started, lastX: x, lastY: y, lastTime: started,
      dx: 0, dy: 0, vx: 0, vy: 0, axis: null, held: false,
      timer: setTimeout(() => {
        if (!drag.current || drag.current.axis) return;
        drag.current.held = true;
        viewer.current?.setAttribute('data-held', '');
        setPaused(true);
      }, 220),
    };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const { clientX: x, clientY: y, timeStamp } = event;
    const dx = x - gesture.x;
    const dy = y - gesture.y;
    const dt = Math.max(1, timeStamp - gesture.lastTime);
    gesture.vx = 0.6 * gesture.vx + 0.4 * (x - gesture.lastX) / dt;
    gesture.vy = 0.6 * gesture.vy + 0.4 * (y - gesture.lastY) / dt;
    Object.assign(gesture, { lastX: x, lastY: y, lastTime: timeStamp, dx, dy });
    if (!gesture.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(gesture.timer);
      gesture.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : dy > 0 ? 'y' : 'none';
      viewer.current?.removeAttribute('data-held');
      setPaused(true);
    }
    if (reduced()) return;
    if (gesture.axis === 'x') {
      place(clampTurn(-dx / event.currentTarget.clientWidth), dx === 0 ? turn.current?.dir ?? 1 : dx < 0 ? 1 : -1);
    }
    if (gesture.axis === 'y') {
      const pull = Math.max(0, dy);
      const share = Math.min(1, pull / window.innerHeight);
      event.currentTarget.style.transform = `translateY(${pull}px) scale(${1 - 0.3 * share})`;
      viewer.current?.style.setProperty('--dim', String(Math.max(0, 1 - 1.6 * share)));
    }
  }

  function release(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const { axis, dx, dy, vx, vy, held, started } = gesture;
    clearTimeout(gesture.timer);
    drag.current = null;
    viewer.current?.removeAttribute('data-held');
    const pager = event.currentTarget;
    const width = pager.clientWidth;
    if (axis === 'x') {
      const dir = dx === 0 ? turn.current?.dir ?? 1 : dx < 0 ? 1 : -1;
      const go = !cancelled && (Math.abs(dx) > width * 0.2 || (Math.abs(vx) > 0.4 && Math.sign(vx) === Math.sign(dx)));
      if (reduced()) show(at + (go ? dir : 0));
      else settle(clampTurn(-dx / width), go ? dir : 0, dir, -vx * 1000 / width);
      return;
    }
    if (axis === 'y') {
      if (!cancelled && (dy > 110 || vy > 0.5)) {
        close();
        return;
      }
      if (!reduced()) {
        clearTimeout(pullTimer.current);
        pager.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
        pager.style.transform = '';
        viewer.current?.style.removeProperty('--dim');
        pullTimer.current = setTimeout(() => { pager.style.transition = ''; }, 220);
      }
    }
    if (cancelled || held || axis || event.timeStamp - started >= 220) {
      if (finished.current) show(at + 1);
      else setPaused(false);
      return;
    }
    const left = pager.getBoundingClientRect().left;
    show(at + (event.clientX - left < width * 0.3 ? -1 : 1));
  }

  useLayoutEffect(() => {
    function storyKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        glide(event.key === 'ArrowRight' ? 1 : -1);
      }
    }

    window.addEventListener('keydown', storyKeyDown);
    return () => window.removeEventListener('keydown', storyKeyDown);
  });

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the modal loops Tab across its controls
    <div
      ref={viewer}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the viewer animates in place and manages modal focus
      role="dialog"
      aria-modal="true"
      aria-label={name}
      data-closing={closing ? '' : undefined}
      style={{ transformOrigin: origin }}
      className="kit-story fixed inset-0 z-30 isolate flex flex-col overflow-clip text-white desk:items-center desk:justify-center"
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black opacity-[var(--dim,1)] desk:bg-[#1a1a1a]" />
      <div
        ref={stage}
        data-testid="story-stage"
        className="kit-story-stage relative aspect-[9/16] min-h-0 w-full flex-[0_1_auto] touch-none cursor-grab select-none perspective-[1100px] active:cursor-grabbing"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={(event) => release(event)}
        onPointerCancel={(event) => release(event, true)}
        onLostPointerCapture={(event) => release(event, true)}
        onContextMenu={(event) => event.preventDefault()}
        onDragStart={(event) => event.preventDefault()}
      >
        {(incoming === null ? [at] : [at, incoming]).map((index) => {
          const pane = offered[index]!;
          const current = index === at;
          const label = templateName(t, pane.id);
          const length = `0:${String(Math.round(pane.durationFor(SAMPLES.length))).padStart(2, '0')}`;
          return (
            <div
              key={pane.id}
              data-face={index}
              inert={!current}
              aria-hidden={current ? undefined : true}
              className="kit-story-face absolute inset-0 isolate overflow-hidden rounded-lg bg-kit-surface-2 backface-hidden will-change-transform"
            >
              <Art name={`tpl-${pane.id}`} width={540} height={960} lazy={false} className="absolute inset-0 size-full object-cover" />
              <TemplatePreview
                tpl={pane}
                locale={locale}
                mode={current ? 'play' : 'still'}
                size="story"
                paused={paused || closing}
                className="absolute inset-0 size-full object-cover"
                onProgress={current ? (frame, total) => {
                  face(index)?.style.setProperty('--played', String(frame / Math.max(1, total - 1)));
                } : undefined}
                onEnd={current ? () => {
                  finished.current = true;
                  if (!busy.current && !leaving.current && !drag.current) show(at + 1);
                } : undefined}
              />
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-1 h-[120px] bg-linear-to-b from-black/50 to-transparent" />
              <div aria-hidden="true" className="kit-story-chrome pointer-events-none absolute inset-x-2 top-2.5 z-3 flex gap-[3px] transition-opacity duration-150">
                {offered.map(({ id }, i) => (
                  <span key={id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/35">
                    <span className={`block size-full origin-left bg-white ${i === index ? 'scale-x-[var(--played,0)]' : i > index ? 'scale-x-0' : ''}`} />
                  </span>
                ))}
              </div>
              <div className="kit-story-chrome absolute top-5 right-0.5 left-3 z-3 flex items-center gap-2.5 transition-opacity duration-150 [text-shadow:0_1px_2px_#0005]">
                <Art name={`tpl-${pane.id}`} width={32} height={32} lazy={false} className="size-8 shrink-0 rounded-full object-cover ring-1 ring-white/20" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm leading-[18px]"><b className="font-semibold">{label}</b><span className="ml-1.5 text-white/70 tabular-nums">{length}</span></p>
                  <p className="truncate text-xs">{pane.soundtrack ? t.photoAndVideo : t.stepPick}</p>
                </div>
                {current && (
                  <button type="button" ref={closeButton} aria-label={t.close} onClick={close} className="focus-inset -ml-2 grid size-11 shrink-0 place-items-center rounded-lg active:opacity-50">
                    <Icon name="cross" className="size-[26px] drop-shadow-[0_1px_2px_#0006]" />
                  </button>
                )}
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-5 bg-black opacity-[var(--shade,0)]" />
            </div>
          );
        })}
      </div>
      <div className="kit-story-dock flex shrink-0 px-4 pt-3.5 pb-[18px] opacity-[var(--dim,1)] desk:px-0 desk:pb-0">
        <button
          type="button"
          aria-label={t.cardPick.replace('{name}', name)}
          disabled={!ready || closing}
          onClick={() => { if (!busy.current && !drag.current && !leaving.current) onPick(tpl.id); }}
          className="pointer-events-auto h-11 w-full rounded-full bg-white px-4 text-[15px] font-semibold text-black transition-opacity duration-150 enabled:hover:bg-[#e8e8e8] enabled:active:opacity-70 disabled:opacity-30"
        >
          {t.pickFromAlbum}
        </button>
      </div>
      {([-1, 1] as const).map((dir) => (
        <button
          key={dir}
          type="button"
          aria-label={templateName(t, offered[wrap(at + dir)]!.id)}
          onClick={() => glide(dir)}
          className="kit-story-arrow absolute z-5 grid size-11 place-items-center rounded-full active:opacity-60"
          data-direction={dir}
        >
          <span className="grid size-8 place-items-center rounded-full bg-white/85 text-black">
            <Icon name={dir === 1 ? 'chevronRight' : 'chevronLeft'} className="size-4" />
          </span>
        </button>
      ))}
    </div>
  );
}
