import { dueItems, reviewItems, type KairosEvent, type ReviewItem } from '@kairos/core';
import { isMarked } from '../practice/recorder';
import type { SessionOutcome } from '../practice/finish';
import type { QIndex } from '../saved/qindex';
import type { SessionDoc } from '../store';

const DAY_MS = 86_400_000;
export const REVIEW_SIZE = 20;

export const TYPE_LABEL: Record<string, string> = {
  SCQ: 'Choose one', MSQ: 'Choose several', NVQ: 'Work out a number', INT: 'Work out a number', MATCH: 'Match (options)', PARA_CHILD: 'Passage', ASSERT_REASON: 'Assertion and reason',
  TF: 'True or false', FILL: 'Fill in the blank', ORDER: 'Put in order', PAIRS: 'Match the pairs', WRITE: 'Written answers',
};

const outcome = (s: SessionDoc): SessionOutcome | null => {
  const o = s.outcome as SessionOutcome | undefined;
  return o && Array.isArray(o.right) && Array.isArray(o.wrong) ? o : null;
};

export interface Placed { id: string; exam: string; chapter: string }
export interface ReviewState {
  /** due now, per exam, wrong ones first */
  due: Record<string, Placed[]>;
  /** how many of those were wrong last time */
  wrong: Record<string, number>;
  /** scheduled for later */
  later: number;
  flagged: Record<string, Placed[]>;
}

/** Review state from finished sessions. Questions that left the bank (or are the student's uploads) are not in the index and are skipped. */
export function reviewState(sessions: readonly SessionDoc[], index: QIndex, now: number): ReviewState {
  const place = (id: string): Placed | null => { const r = index[id]; return r ? { id, exam: r[0], chapter: r[1] } : null; };
  const group = (ids: readonly string[]) => {
    const out: Record<string, Placed[]> = {};
    for (const id of ids) { const p = place(id); if (p) (out[p.exam] ??= []).push(p); }
    return out;
  };
  const items = reviewItems(sessions.flatMap((s) => { const o = outcome(s); return o ? [{ endedAt: s.endedAt ?? s.startedAt, right: o.right, wrong: o.wrong }] : []; }));
  const due = dueItems(items, now);
  const wrong: Record<string, number> = {};
  for (const i of due as ReviewItem[]) { const p = i.wrong ? place(i.qid) : null; if (p) wrong[p.exam] = (wrong[p.exam] ?? 0) + 1; }
  // the latest session that touched a question decides whether it is still flagged
  const flag = new Map<string, boolean>();
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const ev = (s.events ?? []) as KairosEvent[];
    for (const id of new Set(ev.filter((e) => e.a === 'mark' || e.a === 'unmark').map((e) => e.q))) flag.set(id, isMarked(ev, id));
  }
  return { due: group(due.map((i) => i.qid)), wrong, later: items.length - due.length, flagged: group([...flag].filter(([, on]) => on).map(([id]) => id).reverse()) };
}

export interface DayCount { day: number; n: number }
/** Questions answered per day, oldest first, ending today (local days). */
export function lastDays(sessions: readonly SessionDoc[], now: number, days = 14): DayCount[] {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const out = Array.from({ length: days }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() - (days - 1 - i)); return { day: d.getTime(), n: 0 }; });
  for (const s of sessions) {
    const o = outcome(s);
    const sum = s.summary as { n?: number } | undefined;
    const n = o ? o.right.length + o.wrong.length : (sum?.n ?? 0);
    const t = s.endedAt ?? s.startedAt;
    const slot = [...out].reverse().find((d) => d.day <= t);
    if (slot && t < now + DAY_MS) slot.n += n;
  }
  return out;
}

/** Right / answered per format, weakest first. */
export function byFormat(sessions: readonly SessionDoc[]): { type: string; label: string; right: number; n: number }[] {
  const sum = new Map<string, [number, number]>();
  for (const s of sessions) for (const [t, [r, n]] of Object.entries(outcome(s)?.types ?? {})) {
    const c = sum.get(t) ?? [0, 0];
    sum.set(t, [c[0] + r, c[1] + n]);
  }
  return [...sum].map(([type, [right, n]]) => ({ type, label: TYPE_LABEL[type] ?? type, right, n })).sort((a, b) => a.right / a.n - b.right / b.n);
}
