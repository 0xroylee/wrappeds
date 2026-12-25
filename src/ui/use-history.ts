import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '../i18n';
import {
  deleteProject,
  type ListedProject,
  listProjects,
  loadProject,
  saveProject,
  StorageError,
} from '../storage/history';
import { type EditorState, toProject } from './editor-state';

/** The history as the screens see it. No failure here ever reaches the export. */
export function useHistory(atHome: boolean) {
  const [projects, setProjects] = useState<readonly ListedProject[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  /** Why the video just made was not kept. */
  const [notSaved, setNotSaved] = useState<StorageError['reason'] | null>(null);

  const refresh = useCallback(
    () =>
      listProjects().then(setProjects, (error: unknown) => {
        console.warn(error);
        setUnavailable(true);
      }),
    [],
  );

  useEffect(() => {
    if (atHome) void refresh();
    else setOpenFailed(false);
  }, [atHome, refresh]);

  /** Keeps the video just made from `state` as the record `id`. */
  const save = (state: EditorState, id: string, locale: Locale) => {
    setNotSaved(null);
    saveProject(toProject(state, id, locale, Date.now()), state.photos).then(
      (first) => {
        // Asked once, with the first video: keeps the browser from clearing it when space runs low.
        if (first) void navigator.storage?.persist?.().catch(() => {});
        // The home page may already be on screen.
        void refresh();
      },
      (error: unknown) => {
        console.warn(error);
        setNotSaved(error instanceof StorageError ? error.reason : 'failed');
      },
    );
  };

  const load = async (id: string) => {
    setOpenFailed(false);
    try {
      const saved = await loadProject(id);
      if (!saved) setOpenFailed(true);
      return saved;
    } catch (error) {
      console.warn(error);
      setOpenFailed(true);
      return null;
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteProject(id);
    } catch (error) {
      console.warn(error);
    }
    await refresh();
  };

  return { projects, unavailable, openFailed, notSaved, save, load, remove };
}
