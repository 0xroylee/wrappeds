import type { ReactNode } from 'react';

/**
 * The dark 9:16 stage with a bar under it. Editing and exporting share it, so the preview and the
 * button stay exactly where they were.
 */
export default function EditorFrame({ preview, bar }: { preview: ReactNode; bar: ReactNode }) {
  return (
    <div className="fixed inset-0 flex justify-center bg-black text-white">
      <div className="flex w-full max-w-md flex-col gap-3 px-4 pt-3 pb-5">
        <div className="flex min-h-0 flex-1 justify-center">
          <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-2xl bg-neutral-900">{preview}</div>
        </div>
        <div className="flex h-12 shrink-0 items-center justify-between">{bar}</div>
      </div>
    </div>
  );
}
