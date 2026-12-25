import { describe, expect, it } from 'vitest';
import { REVIEW_STEPS_DAYS, dueItems, reviewItems } from './review';

const DAY = 86_400_000;
const T = 1_800_000_000_000;
const s = (day: number, right: string[], wrong: string[] = []) => ({ endedAt: T + day * DAY, right, wrong });

describe('question review schedule', () => {
  it('a wrong answer is due at once, a right one after a day', () => {
    const items = reviewItems([s(0, ['r'], ['w'])]);
    expect(dueItems(items, T).map((i) => i.qid)).toEqual(['w']);
    expect(dueItems(items, T + DAY).map((i) => i.qid)).toEqual(['w', 'r']);
  });
  it('steps out 1, 3, 7, 16, 35 days and stays at the last step', () => {
    const days = REVIEW_STEPS_DAYS.map((_, n) => {
      const it = reviewItems(Array.from({ length: n + 1 }, (_x, i) => s(i, ['q'])))[0]!;
      return (it.due - it.last) / DAY;
    });
    expect(days).toEqual([1, 3, 7, 16, 35]);
    const seven = reviewItems(Array.from({ length: 7 }, (_x, i) => s(i, ['q'])))[0]!;
    expect((seven.due - seven.last) / DAY).toBe(35);
  });
  it('a miss resets the streak, whatever order the sessions arrive in', () => {
    const it = reviewItems([s(9, ['q']), s(0, ['q']), s(5, [], ['q'])])[0]!;
    expect(it).toMatchObject({ streak: 1, wrong: false, due: T + 10 * DAY });
  });
  it('most overdue first among the right ones; ties are stable', () => {
    const items = reviewItems([s(0, ['b', 'a']), s(1, ['c'])]);
    expect(dueItems(items, T + 9 * DAY).map((i) => i.qid)).toEqual(['a', 'b', 'c']);
  });
});
