/**
 * Question-level review schedule. A wrong answer is due straight away; each right answer in a row pushes the
 * question further out. Pure: derived from finished sessions, so nothing extra is stored.
 */
export const REVIEW_STEPS_DAYS = [1, 3, 7, 16, 35] as const;
const DAY_MS = 86_400_000;

export interface ReviewSession {
  endedAt: number;
  right: readonly string[];
  wrong: readonly string[];
}
export interface ReviewItem {
  qid: string;
  /** right answers in a row since the last wrong one */
  streak: number;
  /** last answered */
  last: number;
  due: number;
  /** last answer was wrong */
  wrong: boolean;
}

export function reviewItems(sessions: readonly ReviewSession[]): ReviewItem[] {
  const items = new Map<string, ReviewItem>();
  for (const s of [...sessions].sort((a, b) => a.endedAt - b.endedAt)) {
    for (const qid of s.wrong) items.set(qid, { qid, streak: 0, last: s.endedAt, due: s.endedAt, wrong: true });
    for (const qid of s.right) {
      const streak = (items.get(qid)?.streak ?? 0) + 1;
      const step = REVIEW_STEPS_DAYS[Math.min(streak, REVIEW_STEPS_DAYS.length) - 1]!;
      items.set(qid, { qid, streak, last: s.endedAt, due: s.endedAt + step * DAY_MS, wrong: false });
    }
  }
  return [...items.values()];
}

/** Due now: wrong ones first, then the most overdue. */
export function dueItems(items: readonly ReviewItem[], now: number): ReviewItem[] {
  return items
    .filter((i) => i.due <= now)
    .sort((a, b) => Number(b.wrong) - Number(a.wrong) || a.due - b.due || (a.qid < b.qid ? -1 : 1));
}
