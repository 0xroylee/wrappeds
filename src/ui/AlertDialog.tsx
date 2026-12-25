import { type ReactNode, useEffect, useId, useRef } from 'react';

/** One choice in an alert. */
export const ALERT_ROW = 'focus-inset h-12 border-t border-ink/15 text-[15px] hover:bg-ink/6';

/**
 * The cream alert over a dimmed page. A modal `<dialog>`, so the keyboard stays inside it, Escape cancels and the
 * page behind takes no tap. The focus starts on the question, so no choice looks already taken after a tap, and
 * Enter cannot throw anything away; Tab goes to the first button, so put the harmless choice first.
 * Open for as long as it is mounted.
 */
export default function AlertDialog({
  title,
  body,
  trigger,
  onCancel,
  children,
}: {
  title: string;
  body?: string;
  /** What gets the focus back when the alert goes, if it is still on the page. Safari does not focus a tapped button. */
  trigger?: HTMLElement;
  onCancel: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    dialog.current!.showModal();
    question.current!.focus();
    return () => {
      if (trigger?.isConnected) trigger.focus();
    };
  }, [trigger]);

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={body && `${id}-body`}
      // Escape closes a dialog without a click.
      onClose={onCancel}
      className="alert m-auto w-[calc(100%-5.5rem)] max-w-75 flex-col overflow-hidden rounded-[14px] bg-cream text-center text-ink shadow-2xl backdrop:bg-black/55 open:flex"
    >
      <div ref={question} tabIndex={-1} className="quiet-focus px-5 pt-6 pb-5">
        <h2 id={`${id}-title`} className="font-hand text-xl font-medium text-balance">
          {title}
        </h2>
        {body && (
          <p id={`${id}-body`} className="mt-2 text-sm leading-normal text-pretty text-ink-2">
            {body}
          </p>
        )}
      </div>
      {children}
    </dialog>
  );
}
