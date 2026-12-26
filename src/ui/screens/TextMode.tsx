import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { graphemes, LIMITS, sanitizeDraft } from '../../core/text';
import { type Dictionary, fill } from '../../i18n';
import type { Photo } from '../editor-state';
import { EditorSheet } from './EditorSheet';

/**
 * One line of text with a grapheme limit. A textarea, because an input drops pasted newlines where
 * they should become spaces.
 */
function Field({
  label,
  value,
  max,
  autoFocus,
  onChange,
  onDone,
}: {
  label: string;
  value: string;
  max: number;
  autoFocus?: boolean;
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
    <div className="mt-3 w-full">
      <div className="mb-2 flex items-center justify-between font-semibold">
        <span>{label}</span>
        <span className="text-xs font-normal text-kit-text-2 tabular-nums">{graphemes(value).length} / {max}</span>
      </div>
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
        className="field-sizing-content block min-h-11 w-full resize-none rounded-lg bg-kit-surface-2 px-3 py-3 text-base leading-5 text-kit-text caret-kit-blue placeholder:text-kit-text-2"
      />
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
    <EditorSheet t={t} label={fill(t.captionHeading, number)} title={fill(t.captionHeading, number)} onDone={done} keyboard>
      <Field
        label={t.captionLabel}
        value={caption}
        max={LIMITS.caption}
        autoFocus
        onChange={setCaption}
        onDone={done}
      />
      <p className="pt-3 text-xs text-kit-text-2">{t.captionNote}</p>
    </EditorSheet>
  );
}

export function TitleMode({
  t,
  initialTitle,
  initialSubtitle,
  onDone,
}: {
  t: Dictionary;
  initialTitle: string;
  initialSubtitle: string;
  onDone: (title: string, subtitle: string) => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [subtitle, setSubtitle] = useState(initialSubtitle);
  const done = () => onDone(title, subtitle);
  return (
    <EditorSheet t={t} label={t.titleHeading} title={t.titleHeading} onDone={done} keyboard>
      <Field
        label={t.titleLabel}
        value={title}
        max={LIMITS.title}
        autoFocus
        onChange={setTitle}
        onDone={done}
      />
      <Field label={t.subtitleLabel} value={subtitle} max={LIMITS.subtitle} onChange={setSubtitle} onDone={done} />
    </EditorSheet>
  );
}
