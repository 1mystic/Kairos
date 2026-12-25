import { describe, expect, it } from 'vitest';
import type { SessionDoc } from '../store';
import { idsLink } from './links';
import { byFormat, lastDays, reviewState } from './model';

const DAY = 86_400_000;
const NOW = new Date(2027, 0, 15, 12).getTime();
const index = { a: ['STATS', 'STA.X'], b: ['SQL', 'SQL.J'], c: ['STATS', 'STA.Y'] } as const;
const sess = (daysAgo: number, over: Partial<SessionDoc>): SessionDoc => ({ id: `s${daysAgo}`, startedAt: NOW - daysAgo * DAY, endedAt: NOW - daysAgo * DAY, ...over });

describe('review model', () => {
  const sessions = [
    sess(2, { outcome: { right: ['a'], wrong: ['b', 'gone'], types: { SCQ: [1, 2] } }, events: [{ t: 0, q: 'c', a: 'mark', ctx: 'practice' }] }),
    sess(0, { outcome: { right: ['c'], wrong: [], types: { SCQ: [1, 1], FILL: [0, 1] } }, events: [] }),
    sess(1, { summary: { n: 4 } }), // an older session without an outcome
  ];
  it('groups due questions by exam, skips ones no longer in the bank, keeps flags', () => {
    const s = reviewState(sessions, index as never, NOW);
    expect(s.due).toEqual({ SQL: [{ id: 'b', exam: 'SQL', chapter: 'SQL.J' }], STATS: [{ id: 'a', exam: 'STATS', chapter: 'STA.X' }] });
    expect(s.wrong).toEqual({ SQL: 1 });
    expect(s.later).toBe(1);
    expect(s.flagged.STATS!.map((x) => x.id)).toEqual(['c']);
  });
  it('counts answers per day, old sessions included', () => {
    expect(lastDays(sessions, NOW, 3).map((d) => d.n)).toEqual([3, 4, 1]);
  });
  it('sums formats, weakest first', () => {
    expect(byFormat(sessions).map((f) => [f.type, f.right, f.n])).toEqual([['FILL', 0, 1], ['SCQ', 2, 3]]);
  });
  it('builds a session link over exact questions', () => {
    expect(idsLink('STATS', [{ id: 'a', chapter: 'STA.X' }, { id: 'c', chapter: 'STA.X' }])).toBe('/practice/STATS/mixed?chapters=STA.X&mode=relaxed&ids=a,c');
  });
});
