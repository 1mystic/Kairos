import { useCallback, useMemo, useSyncExternalStore } from 'react';

/**
 * Read ticks and saved pages: small per-device lists in localStorage (same idea as the DSA hub's solved list).
 * Not synced, so they cost no Firestore reads or writes.
 */
const KEYS = { read: 'kairos-notes-read', saved: 'kairos-notes-saved' } as const;
export type MarkKind = keyof typeof KEYS;
const EVENT = 'kairos-notes-marks';

const raw = (k: MarkKind): string => { try { return localStorage.getItem(KEYS[k]) ?? '[]'; } catch { return '[]'; } };
export function parseMarks(s: string): Set<string> {
  try {
    const v: unknown = JSON.parse(s);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}
export function toggleMark(k: MarkKind, id: string): void {
  const cur = parseMarks(raw(k));
  if (!cur.delete(id)) cur.add(id);
  try { localStorage.setItem(KEYS[k], JSON.stringify([...cur])); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}
function subscribe(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener(EVENT, cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(EVENT, cb); };
}
export function useMarks(k: MarkKind): { has(id: string): boolean; toggle(id: string): void; size: number } {
  const s = useSyncExternalStore(subscribe, () => raw(k), () => '[]');
  const set = useMemo(() => parseMarks(s), [s]);
  const toggle = useCallback((id: string) => toggleMark(k, id), [k]);
  return { has: (id) => set.has(id), toggle, size: set.size };
}
