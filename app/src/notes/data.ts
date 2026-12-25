import { useEffect, useState } from 'react';

/** Written by pipeline/promptuarium/build.py. */
export interface NotesPageRef { id: string; title: string; note: string; chapter: string | null; secs: string[]; n: number }
export interface NotesTrack { exam: string; title: string; point: string; pages: NotesPageRef[] }
export interface NotesIndex { v: 1; tracks: NotesTrack[] }

export interface NotesSection { h: string; b: string[]; topic?: string; gist?: string; keys?: string[]; trap?: string[]; levels?: string[] }
export type FigureNode = [tag: string, attrs: Record<string, string>, children: Array<FigureNode | string>];
export interface NotesPage {
  id: string;
  exam: string;
  chapter: string | null;
  title: string;
  point: string;
  meta: [string, string][];
  sections: NotesSection[];
  tables: { h: string; head: string[]; rows: string[][] }[];
  sheet: string[];
  sources: [string, string][];
  figure?: { cap: string; label: string; svg: FigureNode };
}
/** [page id, section index (-1 = revision sheet), heading, plain text] */
export type SearchRow = [string, number, string, string];

const memo = new Map<string, Promise<unknown>>();
export function loadNotes<T>(file: string): Promise<T> {
  let p = memo.get(file) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`/notes-data/${file}.json`).then((r) => {
      if (!r.ok) throw new Error(`notes: HTTP ${r.status}`);
      return r.json() as Promise<T>;
    });
    p.catch(() => memo.delete(file)); // a failure is not remembered, so retry works
    memo.set(file, p);
  }
  return p;
}
export const resetNotesMemo = (): void => memo.clear();

export const loadIndex = () => loadNotes<NotesIndex>('index');
/** `ref` is a page id or a chapter id. Only ids in the index are ever fetched. */
export function findPage(index: NotesIndex, ref: string): { track: NotesTrack; page: NotesPageRef; prev?: NotesPageRef; next?: NotesPageRef } | null {
  for (const track of index.tracks) {
    const i = track.pages.findIndex((p) => p.id === ref || p.chapter === ref);
    const page = track.pages[i];
    if (page) return { track, page, ...(track.pages[i - 1] ? { prev: track.pages[i - 1]! } : {}), ...(track.pages[i + 1] ? { next: track.pages[i + 1]! } : {}) };
  }
  return null;
}

export interface Loaded<T> { data: T | null; error: boolean; retry(): void }
export function useLoaded<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [s, set] = useState<{ key: string; data: T | null; error: boolean }>({ key, data: null, error: false });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    load().then((data) => live && set({ key, data, error: false }), () => live && set({ key, data: null, error: true }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n]);
  const mine = s.key === key;
  return { data: mine ? s.data : null, error: mine && s.error, retry: () => { set({ key, data: null, error: false }); setN((x) => x + 1); } };
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/[`*\\]/g, '');
export interface Hit { row: SearchRow; score: number }
/** Every word must appear; heading matches rank first. */
export function searchNotes(rows: readonly SearchRow[], query: string, limit = 40): Hit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out: Hit[] = [];
  for (const row of rows) {
    const h = fold(row[2]);
    const all = `${h} ${fold(row[3])}`;
    if (!words.every((w) => all.includes(w))) continue;
    out.push({ row, score: words.reduce((s, w) => s + (h.includes(w) ? 3 : 1), 0) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
/** Text around the first match, for a result line. */
export function excerpt(text: string, query: string, len = 150): string {
  const plain = text.replace(/[`*\\]/g, '');
  const w = fold(query).split(/\s+/).find((x) => x && fold(plain).includes(x));
  const at = w ? Math.max(0, fold(plain).indexOf(w) - 40) : 0;
  return `${at > 0 ? '…' : ''}${plain.slice(at, at + len).trim()}${at + len < plain.length ? '…' : ''}`;
}
