import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { graphemes, LIMITS, sanitizeDraft } from '../../core/text';
import { type Dictionary, fill } from '../../i18n';
import type { Photo } from '../editor-state';

/**
 * One line of text with a grapheme limit. A textarea, because an input drops pasted newlines where
 * they should become spaces.
 */
function Field({
  label,
  value,
  max,
  autoFocus,
  className,
  onChange,
  onDone,
}: {
  label: string;
  value: string;
  max: number;
  autoFocus?: boolean;
  className: string;
  onChange: (value: string) => void;
  onDone: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  // Typing carries on after what is already there.
  useEffect(() => {
    const element = field.current!;
    if (autoFocus) element.setSelectionRange(element.value.length, element.value.length);
  }, [autoFocus]);
  function keyDown(event: KeyboardEvent) {
    // Enter and Escape belong to the input method while it is composing.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      onDone();
    }
  }
  return (
    <div className="w-full">
      <textarea
        aria-label={label}
        rows={1}
        value={value}
        placeholder={label}
        ref={field}
        autoFocus={autoFocus}
        enterKeyHint="done"
        onKeyDown={keyDown}
        onChange={(event) => {
          const next = event.target.value;
          // Cutting text in the middle of a composition would break it; it is cut when it ends.
          onChange((event.nativeEvent as InputEvent).isComposing ? next : sanitizeDraft(next, max));
        }}
        onCompositionEnd={(event) => onChange(sanitizeDraft(event.currentTarget.value, max))}
        className={`field-sizing-content w-full resize-none bg-transparent text-center caret-accent placeholder:text-white/70 ${className}`}
      />
      <span className="block text-right text-[13px] font-semibold text-white/80 tabular-nums">
        {graphemes(value).length} / {max}
      </span>
    </div>
  );
}

function Screen({
  t,
  heading,
  background,
  onDone,
  children,
}: {
  t: Dictionary;
  heading: string;
  background: string;
  onDone: () => void;
  children: ReactNode;
}) {
  return (
    <div className="enter-fade fixed inset-0 z-30 flex justify-center bg-black text-white">
      <div role="dialog" aria-modal="true" aria-label={heading} className="relative flex w-full max-w-md flex-col">
        {/* oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise */}
        <img src={background} alt="" className="absolute inset-0 size-full object-cover opacity-45" />
        <div className="relative flex h-14 items-center justify-between pr-2 pl-4">
          <h2 className="text-[15px] font-bold drop-shadow-md">{heading}</h2>
          <button type="button" onClick={onDone} className="h-11 rounded-xl px-2 text-base font-bold drop-shadow-md hover:bg-white/15">
            {t.sheetDone}
          </button>
        </div>
        {/* In the upper half, clear of the keyboard. */}
        <div className="relative flex flex-col items-center gap-4 px-6 pt-[14vh] drop-shadow-md">{children}</div>
      </div>
    </div>
  );
}

export function CaptionMode({
  t,
  photo,
  number,
  onDone,
}: {
  t: Dictionary;
  photo: Photo;
  number: number;
  onDone: (caption: string) => void;
}) {
  const [caption, setCaption] = useState(photo.caption);
  const done = () => onDone(caption);
  return (
    <Screen t={t} heading={fill(t.captionHeading, number)} background={photo.thumb} onDone={done}>
      <Field
        label={t.captionLabel}
        value={caption}
        max={LIMITS.caption}
        autoFocus
        className="text-[27px] font-extrabold"
        onChange={setCaption}
        onDone={done}
      />
      <p className="rounded-full bg-black/45 px-4 py-2 text-center text-xs">{t.captionNote}</p>
    </Screen>
  );
}

export function TitleMode({
  t,
  background,
  initialTitle,
  initialSubtitle,
  onDone,
}: {
  t: Dictionary;
  background: string;
  initialTitle: string;
  initialSubtitle: string;
  onDone: (title: string, subtitle: string) => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [subtitle, setSubtitle] = useState(initialSubtitle);
  const done = () => onDone(title, subtitle);
  return (
    <Screen t={t} heading={t.titleHeading} background={background} onDone={done}>
      <Field
        label={t.titleLabel}
        value={title}
        max={LIMITS.title}
        autoFocus
        className="text-[32px] font-extrabold"
        onChange={setTitle}
        onDone={done}
      />
      <Field label={t.subtitleLabel} value={subtitle} max={LIMITS.subtitle} className="text-lg" onChange={setSubtitle} onDone={done} />
    </Screen>
  );
}
