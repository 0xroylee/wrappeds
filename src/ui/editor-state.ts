import type { PhotoAsset } from '../media/photo-pipeline';

/** `thumb` is an object URL of the small tier. The shell creates and revokes it. */
export type Photo = PhotoAsset & { thumb: string };

export type Toast = { id: number; kind: 'unreadable' | 'truncated'; count: number };

export type EditorState = {
  phase: 'home' | 'preparing' | 'edit';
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
  | { type: 'toastExpired'; id: number };

export const initialState: EditorState = {
  phase: 'home',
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
    case 'toastExpired':
      return { ...state, toasts: state.toasts.filter((toast) => toast.id !== action.id) };
  }
}
