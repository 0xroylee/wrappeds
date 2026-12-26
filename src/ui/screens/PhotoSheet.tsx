import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_PHOTOS } from '../../core/timeline';
import { type Dictionary, fill } from '../../i18n';
import type { Photo } from '../editor-state';
import Icon from '../Icon';

const IMAGE = 'size-full rounded-lg object-cover outline-1 -outline-offset-1 outline-cream/15 [-webkit-touch-callout:none]';

/** How long a deleted photo can be put back. */
const UNDO_MS = 6000;

/** Offers the photo just deleted back. Mounted anew for each delete, so each gets its full time. */
function Offer({ t, onUndo, onExpire }: { t: Dictionary; onUndo: () => void; onExpire: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onExpire, UNDO_MS);
    return () => clearTimeout(timer);
  }, [onExpire]);
  return (
    <div
      data-testid="undo-bar"
      className="enter-rise pointer-events-auto flex items-center gap-1 rounded-full bg-cream py-0.5 pr-1 pl-4 text-sm text-ink shadow-[0_8px_22px_rgb(0_0_0/0.45)]"
    >
      {t.photoRemoved}
      <span aria-hidden="true">·</span>
      <button type="button" onClick={onUndo} className="focus-inset h-11 rounded-full px-3 font-bold hover:bg-ink/8">
        {t.undo}
      </button>
    </div>
  );
}

function Badge({ number }: { number: number }) {
  return (
    <span className="pointer-events-none absolute top-1 right-1 grid size-5.5 place-items-center rounded-full bg-accent text-xs font-bold text-ink tabular-nums ring-[1.5px] ring-white">
      {number}
    </span>
  );
}

/** A photo: hold and drag to move it, and where the template draws captions, tap to write one. */
function Tile({
  t,
  photo,
  number,
  onCaption,
  onRemove,
}: {
  t: Dictionary;
  photo: Photo;
  number: number;
  /** Absent when the template draws no caption. */
  onCaption?: () => void;
  /** `focused` is whether the delete button had the focus, which goes with the tile. */
  onRemove: (focused: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  return (
    <li
      ref={setNodeRef}
      data-testid="photo-tile"
      data-name={photo.name}
      data-photo-id={photo.id}
      data-caption={photo.caption}
      style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined, transition }}
      className={`relative aspect-square ${isDragging ? 'rounded-lg border-2 border-dashed border-cream/45 *:invisible' : ''}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={fill(onCaption ? t.writeCaption : t.photoTile, number)}
        onClick={onCaption}
        className="block size-full touch-manipulation rounded-lg select-none hover:brightness-110"
      >
        {/* oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise */}
        <img src={photo.thumb} alt="" draggable={false} className={IMAGE} />
      </button>
      <Badge number={number} />
      {photo.motion && (
        <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/60 p-1 text-white">
          <Icon name="play" filled className="size-3" />
        </span>
      )}
      {onCaption && photo.caption && (
        <span
          data-testid="caption-mark"
          className="pointer-events-none absolute bottom-1 left-1 grid h-4.5 place-items-center rounded-[5px] bg-cream px-1 text-[10px] font-extrabold text-ink"
        >
          Aa
        </span>
      )}
      {/* A 44px hit area around a 22px mark. */}
      <button
        type="button"
        aria-label={fill(t.removePhoto, number)}
        onClick={(event) => onRemove(event.currentTarget === document.activeElement)}
        className="absolute -top-1.5 -left-1.5 grid size-11 place-items-center rounded-full hover:bg-black/30"
      >
        <span className="grid size-5.5 place-items-center rounded-full bg-black/55 text-white">
          <Icon name="cross" className="size-3 stroke-3" />
        </span>
      </button>
    </li>
  );
}

export default function PhotoSheet({
  t,
  photos,
  covered,
  onAdd,
  onReorder,
  onCaption,
  onRemove,
  offer,
  onUndo,
  onExpire,
  onClose,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  covered: boolean;
  onAdd: () => void;
  onReorder: (from: string, to: string) => void;
  /** Absent when the template draws no caption. */
  onCaption?: (id: string) => void;
  onRemove: (id: string) => void;
  /** The id of the deleted photo that can still be put back. */
  offer: string | null;
  onUndo: () => void;
  onExpire: () => void;
  onClose: () => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A delay, so a swipe still scrolls the grid.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    // Enter is left to the button, where it opens the caption.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );
  const grid = useRef<HTMLOListElement>(null);
  const status = useRef<HTMLDivElement>(null);
  /** Where in the grid the last photo was deleted from, which is where an undo puts it back. */
  const deletedAt = useRef(0);
  /** A place in the grid to focus, once the control that had the focus is gone. */
  const landing = useRef<number>(null);
  useEffect(() => {
    const at = landing.current;
    if (at === null) return;
    landing.current = null;
    const tiles = grid.current!.querySelectorAll<HTMLElement>('[data-testid="photo-tile"] > button:first-of-type');
    // With no photo left, the add tile.
    (tiles[Math.min(at, tiles.length - 1)] ?? grid.current!.querySelector('button'))?.focus();
  }, [photos, offer]);
  // Stable, so that a render does not give the offer its time again.
  const expire = useCallback(() => {
    if (status.current!.contains(document.activeElement)) landing.current = deletedAt.current;
    onExpire();
  }, [onExpire]);
  const numberOf = (id: UniqueIdentifier) => photos.findIndex((photo) => photo.id === id) + 1;
  const held = photos.find((photo) => photo.id === dragging);

  function drop({ active, over }: DragEndEvent) {
    setDragging(null);
    if (over) onReorder(String(active.id), String(over.id));
  }

  return (
    <div inert={covered} aria-hidden={covered || undefined} className="fixed inset-0 z-20 flex justify-center">
      {/* On its own, so that it can fade while the sheet slides. */}
      <div aria-hidden="true" className="enter-fade absolute inset-0 bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.photos}
        className="enter-sheet dusk-sheet relative mt-16 flex w-full max-w-md flex-col rounded-t-2xl shadow-[0_-10px_40px_rgb(0_0_0/0.4)]"
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-cream/40" />
        <div className="flex items-center justify-between pr-2 pl-4">
          <h2 className="text-[17px] font-extrabold">
            {t.photos}
            <span className="ml-1.5 text-[15px] font-normal text-cream/86 tabular-nums">
              {fill(t.sheetCount, photos.length)}
            </span>
          </h2>
          <button type="button" onClick={onClose} className="h-11 rounded-xl px-2 text-base font-bold hover:bg-cream/12">
            {t.sheetDone}
          </button>
        </div>
        <p className="px-4 text-[13px] text-cream/86">{onCaption ? t.sheetHint : t.sheetHintPlain}</p>
        <DndContext
          id="photos"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={({ active }) => setDragging(String(active.id))}
          onDragEnd={drop}
          onDragCancel={() => setDragging(null)}
          accessibility={{
            screenReaderInstructions: { draggable: t.dragHelp },
            announcements: {
              onDragStart: ({ active }) => fill(t.dragStart, numberOf(active.id)),
              onDragOver: ({ over }) => (over ? fill(t.dragOver, numberOf(over.id)) : undefined),
              onDragEnd: ({ over }) => (over ? fill(t.dragEnd, numberOf(over.id)) : t.dragCancel),
              onDragCancel: () => t.dragCancel,
            },
          }}
        >
          {/* While a photo is on offer, the last row can be scrolled clear of the bar. */}
          <ol
            ref={grid}
            className={`focus-inset grid min-h-0 flex-1 grid-cols-4 content-start gap-1 overflow-y-auto px-4 pt-2.5 ${offer ? 'pb-20' : 'pb-8'}`}
          >
            {photos.length < MAX_PHOTOS && (
              <li className="aspect-square">
                <button
                  type="button"
                  onClick={onAdd}
                  className="flex size-full flex-col items-center justify-center gap-1 rounded-lg bg-cream/12 text-xs font-semibold hover:bg-cream/20"
                >
                  <Icon name="plus" />
                  {t.addPhotos}
                </button>
              </li>
            )}
            <SortableContext items={photos.map((photo) => photo.id)} strategy={rectSortingStrategy}>
              {photos.map((photo, i) => (
                <Tile
                  key={photo.id}
                  t={t}
                  photo={photo}
                  number={i + 1}
                  onCaption={onCaption && (() => onCaption(photo.id))}
                  onRemove={(focused) => {
                    deletedAt.current = i;
                    if (focused) landing.current = i;
                    onRemove(photo.id);
                  }}
                />
              ))}
            </SortableContext>
          </ol>
          <DragOverlay>
            {held && (
              <div data-testid="lifted" className="size-full scale-108 rotate-4 rounded-lg shadow-xl">
                {/* oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise */}
                <img src={held.thumb} alt="" className={IMAGE} />
                <Badge number={numberOf(held.id)} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
        {/* Always there, so that what appears in it is announced. */}
        <div ref={status} role="status" className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          {offer && (
            <Offer
              key={offer}
              t={t}
              onUndo={() => {
                // The photo comes back to the focus, however the button was pressed.
                landing.current = deletedAt.current;
                onUndo();
              }}
              onExpire={expire}
            />
          )}
        </div>
      </div>
    </div>
  );
}
