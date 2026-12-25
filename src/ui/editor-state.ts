import type { PhotoAsset } from '../media/photo-pipeline';

/** `thumb` is an object URL of the small tier. The shell creates and revokes it. */
export type Photo = PhotoAsset & { thumb: string };

export type Toast = { id: number; kind: 'unreadable' | 'truncated'; count: number };

/** `stalled` and `restart` are reported after the automatic retry stalled too. */
export type Failure = 'error' | 'stalled' | 'restart';

export type Result = { blob: Blob; url: string; seconds: number };

export type EditorState = {
  phase: 'home' | 'preparing' | 'edit' | 'exporting' | 'done';
  /** Set when this browser cannot make videos. */
  unsupported: boolean;
  percent: number;
  result: Result | null;
  /** Shown as an alert over the editor. */
  failure: Failure | null;
  photos: readonly Photo[];
  /** The batch being read. It joins `photos` only when the whole batch is done. */
  incoming: readonly Photo[];
  progress: { done: number; total: number };
  toasts: readonly Toast[];
  nextToastId: number;
};

export type Action =
  | { type: 'ingestStarted'; total: number }
  | { type: 'photoRead'; done: number; photo: Photo | null }
  | { type: 'ingestFinished'; failed: number; truncated: number }
  | { type: 'ingestCancelled' }
  | { type: 'removed'; id: string }
  | { type: 'unsupported' }
  | { type: 'exportStarted' }
  | { type: 'exportProgressed'; percent: number }
  | { type: 'exportSucceeded'; result: Result }
  | { type: 'exportFailed'; failure: Failure }
  | { type: 'exportCancelled' }
  | { type: 'failureDismissed' }
  | { type: 'resultClosed' }
  | { type: 'startedOver' }
  | { type: 'toastExpired'; id: number };

export const initialState: EditorState = {
  phase: 'home',
  unsupported: false,
  percent: 0,
  result: null,
  failure: null,
  photos: [],
  incoming: [],
  progress: { done: 0, total: 0 },
  toasts: [],
  nextToastId: 1,
};

export function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'ingestStarted':
      return { ...state, phase: 'preparing', incoming: [], progress: { done: 0, total: action.total }, toasts: [] };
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
      if (action.truncated > 0) toasts.push({ id: id++, kind: 'truncated', count: action.truncated });
      return {
        ...state,
        phase: 'edit',
        photos: [...state.photos, ...state.incoming],
        incoming: [],
        toasts,
        nextToastId: id,
      };
    }
    case 'ingestCancelled':
      return { ...state, phase: state.photos.length > 0 ? 'edit' : 'home', incoming: [] };
    case 'removed':
      return { ...state, photos: state.photos.filter((photo) => photo.id !== action.id) };
    case 'unsupported':
      return { ...state, unsupported: true };
    case 'exportStarted':
      return { ...state, phase: 'exporting', percent: 0, result: null, failure: null, toasts: [] };
    case 'exportProgressed':
      // A retry starts again from the first frame; the number shown never goes back.
      return { ...state, percent: Math.max(state.percent, action.percent) };
    case 'exportSucceeded':
      return { ...state, phase: 'done', result: action.result };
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
