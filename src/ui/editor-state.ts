import type { PairGroups } from '../templates/pair-groups';
import type { Adjustment, Adjustments } from '../templates/adjustments';
import { mediaLimit } from '../core/timeline';
import { LIMITS, sanitizeLine } from '../core/text';
import { type Locale, videoStrings } from '../i18n';
import type { UnsupportedReason } from '../media/exporter';
import type { PhotoAsset } from '../media/photo-pipeline';
import type { Draft } from '../projects/import';
import type { Project } from '../storage/history';
import type { Scene, TemplateId } from '../templates/contract';

/**
 * `thumb` is an object URL of the small tier. The shell creates and revokes it.
 * The caption lives on the photo, so it moves with it and goes when it goes.
 */
export type Photo = PhotoAsset & { thumb: string; caption: string };

export type Toast = { id: number; kind: 'unreadable' | 'truncated' | 'duplicates'; count: number };

/** `stalled` and `restart` are reported after the automatic retry stalled too. */
export type Failure = 'error' | 'stalled' | 'restart';

export type Result = { blob: Blob; url: string; seconds: number };

export type EditorState = {
  phase: 'home' | 'preparing' | 'edit' | 'exporting' | 'done';
  /** Set when no video can be made on this page as it is. */
  unsupported: UnsupportedReason | null;
  percent: number;
  result: Result | null;
  /** Shown as an alert over the editor. */
  failure: Failure | null;
  /** In video order. */
  photos: readonly Photo[];
  /** The photo deleted last and where it was, for as long as it can be put back. */
  removed: { photo: Photo; index: number; pairGroups?: PairGroups } | null;
  /** Absent until manually arranged. */
  pairGroups?: PairGroups;
  adjustments: Adjustments;
  templateId: TemplateId;
  /** `null` until edited: the video then shows the words of its language. */
  title: string | null;
  subtitle: string | null;
  /** Every random-looking choice a template makes comes from this. */
  seed: number;
  /** The history record this video is kept in; `null` until it is first made. */
  projectId: string | null;
  /** The language of the video's words when it was reopened from history; `null` means the page's. */
  videoLocale: Locale | null;
  /** The batch being read. It joins `photos` only when the whole batch is done. */
  incoming: readonly Photo[];
  progress: { done: number; total: number };
  toasts: readonly Toast[];
  nextToastId: number;
};

export type Action =
  /** `templateId` is set where the picker was opened for one template; otherwise the chosen one stays. */
  | { type: 'ingestStarted'; total: number; seed: number; templateId?: TemplateId }
  | { type: 'reordered'; from: string; to: string }
  | { type: 'captionSet'; id: string; caption: string }
  | { type: 'textSet'; title: string | null; subtitle: string | null }
  | { type: 'pairsSet'; groups?: PairGroups }
  | { type: 'adjusted'; value: Adjustment }
  | { type: 'templateSet'; templateId: TemplateId }
  | { type: 'photoRead'; done: number; photo: Photo | null }
  | { type: 'ingestFinished'; failed: number; truncated: number; duplicates: number }
  | { type: 'ingestCancelled' }
  | { type: 'removed'; id: string }
  | { type: 'removalUndone' }
  | { type: 'removalDropped' }
  | { type: 'unsupported'; reason: UnsupportedReason }
  | { type: 'exportStarted' }
  | { type: 'exportProgressed'; percent: number }
  | { type: 'exportSucceeded'; result: Result; projectId: string }
  | { type: 'imported'; draft: Draft; photos: Photo[] }
  | { type: 'restored'; project: Project; photos: readonly Photo[] }
  | { type: 'exportFailed'; failure: Failure }
  | { type: 'exportCancelled' }
  | { type: 'failureDismissed' }
  | { type: 'resultClosed' }
  | { type: 'startedOver' }
  | { type: 'toastExpired'; id: number };

export const initialState: EditorState = {
  phase: 'home',
  unsupported: null,
  percent: 0,
  result: null,
  failure: null,
  photos: [],
  removed: null,
  adjustments: {},
  templateId: 'nest',
  title: null,
  subtitle: null,
  seed: 1,
  projectId: null,
  videoLocale: null,
  incoming: [],
  progress: { done: 0, total: 0 },
  toasts: [],
  nextToastId: 1,
};

export function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'ingestStarted':
      return {
        ...state,
        phase: 'preparing',
        templateId: action.templateId ?? state.templateId,
        removed: null,
        // Kept while adding more, so the video does not reshuffle.
        seed: state.photos.length > 0 ? state.seed : action.seed,
        // With no photos left it is a new video, not a change to the one kept.
        projectId: state.photos.length > 0 ? state.projectId : null,
        videoLocale: state.photos.length > 0 ? state.videoLocale : null,
        incoming: [],
        progress: { done: 0, total: action.total },
        toasts: [],
      };
    case 'reordered': {
      const from = state.photos.findIndex((photo) => photo.id === action.from);
      const to = state.photos.findIndex((photo) => photo.id === action.to);
      if (from < 0 || to < 0 || from === to) return state;
      const photos = [...state.photos];
      photos.splice(to, 0, ...photos.splice(from, 1));
      return { ...state, photos };
    }
    case 'captionSet':
      return {
        ...state,
        photos: state.photos.map((photo) =>
          photo.id === action.id ? { ...photo, caption: sanitizeLine(action.caption, LIMITS.caption) } : photo,
        ),
      };
    case 'textSet':
      return {
        ...state,
        title: action.title === null ? null : sanitizeLine(action.title, LIMITS.title),
        subtitle: action.subtitle === null ? null : sanitizeLine(action.subtitle, LIMITS.subtitle),
      };
    case 'pairsSet':
      return { ...state, pairGroups: action.groups };
    case 'adjusted':
      return { ...state, adjustments: { ...state.adjustments, [state.templateId]: action.value } };
    case 'templateSet':
      return { ...state, templateId: action.templateId };
    case 'photoRead':
      return {
        ...state,
        incoming: action.photo ? [...state.incoming, action.photo] : state.incoming,
        progress: { ...state.progress, done: action.done },
      };
    case 'ingestFinished': {
      let id = state.nextToastId;
      const toasts: Toast[] = [];
      if (action.failed > 0) toasts.push({ id: id++, kind: 'unreadable', count: action.failed });
      if (action.duplicates) toasts.push({ id: id++, kind: 'duplicates', count: action.duplicates });
      if (action.truncated > 0) toasts.push({ id: id++, kind: 'truncated', count: mediaLimit(state.templateId) });
      return {
        ...state,
        phase: 'edit',
        photos: [...state.photos, ...state.incoming],
        pairGroups: state.photos.length ? state.pairGroups?.map((group, i) =>
          i === 5 ? [...group, ...state.incoming.map(photo => photo.id)] : group,
        ) : undefined,
        incoming: [],
        toasts,
        nextToastId: id,
      };
    }
    case 'ingestCancelled': {
      if (state.photos.length > 0) return { ...state, phase: 'edit', incoming: [] };
      // Back home, where the main button gives the default template, whichever card was tapped.
      return { ...state, phase: 'home', templateId: initialState.templateId, incoming: [] };
    }
    case 'removed': {
      const index = state.photos.findIndex((photo) => photo.id === action.id);
      if (index < 0) return state;
      const removed = { photo: state.photos[index]!, index, pairGroups: state.pairGroups };
      const pairGroups = state.pairGroups?.map(group => group.filter(id => id !== action.id));
      return { ...state, photos: state.photos.filter((photo) => photo.id !== action.id), pairGroups, removed };
    }
    case 'removalUndone': {
      if (!state.removed) return state;
      const photos = [...state.photos];
      photos.splice(state.removed.index, 0, state.removed.photo);
      return { ...state, photos, pairGroups: state.removed.pairGroups, removed: null };
    }
    case 'removalDropped':
      return { ...state, removed: null };
    case 'unsupported':
      return { ...state, unsupported: action.reason };
    case 'exportStarted':
      return { ...state, phase: 'exporting', percent: 0, result: null, failure: null, toasts: [], removed: null };
    case 'exportProgressed':
      // A retry starts again from the first frame; the number shown never goes back.
      return { ...state, percent: Math.max(state.percent, action.percent) };
    case 'exportSucceeded':
      return { ...state, phase: 'done', result: action.result, projectId: action.projectId };
    case 'imported': {
      const { templateId, seed, title, subtitle, adjustment } = action.draft;
      return {
        ...initialState, phase: 'edit', photos: action.photos, templateId, seed, title, subtitle,
        adjustments: { [templateId]: adjustment },
      };
    }
    case 'restored': {
      // Only from the home page: a slow read must not replace what was started meanwhile.
      if (state.phase !== 'home') return state;
      const { id, locale, templateId, title, subtitle, seed } = action.project;
      return {
        ...initialState,
        unsupported: state.unsupported,
        phase: 'edit',
        photos: action.photos,
        templateId,
        title,
        subtitle,
        seed,
        adjustments: action.project.adjustments ?? {},
        pairGroups: action.project.pairGroups,
        projectId: id,
        videoLocale: locale,
        nextToastId: state.nextToastId,
      };
    }
    case 'exportFailed':
      return { ...state, phase: 'edit', failure: action.failure };
    case 'exportCancelled':
      return { ...state, phase: 'edit' };
    case 'failureDismissed':
      return { ...state, failure: null };
    case 'resultClosed':
      return { ...state, phase: 'edit', result: null };
    case 'startedOver':
      return { ...initialState, unsupported: state.unsupported };
    case 'toastExpired':
      return { ...state, toasts: state.toasts.filter((toast) => toast.id !== action.id) };
  }
}

/** The one description of the video. The preview and the export both draw from it. */
export function buildScene(
  state: Pick<EditorState, 'templateId' | 'title' | 'subtitle' | 'seed' | 'pairGroups'> & { photos: readonly Omit<Photo, 'thumb'>[] },
  locale: Locale,
): Scene {
  const words = videoStrings(locale, state.templateId);
  return {
    templateId: state.templateId,
    pairGroups: state.pairGroups,
    title: state.title ?? words.title,
    subtitle: state.subtitle ?? words.subtitle,
    photos: state.photos.map(({ id, width, height, caption, cutout, motion, detail }) => ({
      id,
      aspect: width / height,
      caption,
      cutout: !!cutout,
      samples: motion?.length,
      detail,
    })),
    seed: state.seed,
    strings: words.strings,
    fontStack: words.fontStack,
  };
}

/** What history keeps of the video just made. */
export function toProject(state: EditorState, id: string, locale: Locale, updatedAt: number): Project {
  const { templateId, title, subtitle, seed, pairGroups } = state;
  const photos = state.photos.map(({ id, name, width, height, caption }) => ({ id, name, width, height, caption }));
  return { v: 1, id, updatedAt, locale, templateId, title, subtitle, seed, photos, ...(pairGroups && { pairGroups }), adjustments: state.adjustments };
}
