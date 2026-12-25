import type { ReactNode } from 'react';

/** The dark 9:16 stage, the template row under it and the bar at the bottom. */
export default function EditorFrame({ preview, picker, bar }: { preview: ReactNode; picker: ReactNode; bar: ReactNode }) {
  return (
    <div className="flex h-full w-full max-w-md flex-col gap-2.5 px-4 pt-3 pb-5">
      <div className="flex min-h-0 flex-1 justify-center">
        <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-[18px] bg-neutral-900 text-white">{preview}</div>
      </div>
      {picker}
      <div className="flex h-12 shrink-0 items-center justify-between">{bar}</div>
    </div>
  );
}
