import { useEffect, useState } from 'react';
import { type Dictionary, fill, videoStrings } from '../../i18n';
import { isIosSafari, isStandalone } from '../../platform/env';
import { HISTORY_CAP, type ListedProject } from '../../storage/history';
import { HomeScreenDialog } from '../HomeScreenSheet';
import Icon from '../Icon';
import { templateName } from '../template-names';

/** The first photo, cut to the video's shape. */
function Cover({ photo }: { photo: Blob }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(photo);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);
  return <img src={url} alt="" className="h-20.5 w-11.5 shrink-0 rounded-lg bg-fill object-cover" />;
}

/** The videos made in this browser, newest first. Shown after the page has loaded, never prerendered. */
export default function HistoryList({
  t,
  projects,
  onOpen,
  onDelete,
}: {
  t: Dictionary;
  projects: readonly ListedProject[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [canAdd] = useState(() => isIosSafari() && !isStandalone());

  return (
    <section aria-labelledby="history-heading" className="pt-4 pb-4 tall:pt-6">
      <div className="flex items-baseline justify-between px-4">
        <h2 id="history-heading" className="text-[15px] font-bold">
          {t.historyHeading}
        </h2>
        <span className="text-[13px] text-neutral-400 tabular-nums">{fill(t.historyCap, HISTORY_CAP)}</span>
      </div>
      <ul className="mt-2 border-t border-neutral-200">
        {projects.map((project) => {
          const title = project.title || videoStrings(project.locale).title;
          const date = new Date(project.updatedAt);
          return (
            <li
              key={project.id}
              data-testid="history-row"
              data-project-id={project.id}
              className="flex items-center border-b border-neutral-200 pr-1"
            >
              <button
                type="button"
                onClick={() => onOpen(project.id)}
                className="flex h-24 min-w-0 flex-1 items-center gap-3 pl-4 text-left"
              >
                <Cover photo={project.cover} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{title}</span>
                  <span className="block pt-0.5 text-[13px] text-neutral-400 tabular-nums">
                    {templateName(t, project.templateId)} · {fill(t.photosCount, project.photos.length)} ·{' '}
                    {date.getMonth() + 1}/{date.getDate()}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={t.historyDelete.replace('{title}', () => title)}
                onClick={() => {
                  if (window.confirm(t.historyDeleteConfirm)) onDelete(project.id);
                }}
                className="grid size-11 shrink-0 place-items-center text-neutral-400"
              >
                <Icon name="more" className="size-6 stroke-3" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex gap-2 px-4 pt-3 text-[13px] leading-relaxed text-neutral-500">
        <Icon name="info" className="mt-0.5 size-4" />
        <p>
          {t.historyLimits}
          {canAdd && (
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="block py-1 font-semibold text-black underline underline-offset-3"
            >
              {t.historyHowToAdd}
            </button>
          )}
        </p>
      </div>
      {helpOpen && <HomeScreenDialog t={t} onDismiss={() => setHelpOpen(false)} />}
    </section>
  );
}
