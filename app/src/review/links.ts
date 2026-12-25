import type { Question } from '@kairos/core';

/** A session over exactly these questions, in this order. */
export function idsLink(exam: string, items: readonly { id: string; chapter: string }[]): string {
  const chapters = [...new Set(items.map((i) => i.chapter))].filter(Boolean);
  return `/practice/${exam}/mixed?chapters=${chapters.join(',')}&mode=relaxed&ids=${items.map((i) => i.id).join(',')}`;
}

/** Same questions again (own uploads need the bank flag so their source is loaded). */
export function retryLink(exam: string, qs: readonly Question[]): string {
  const link = idsLink(exam, qs.map((q) => ({ id: q.id, chapter: q.tax?.chapter ?? '' })));
  return qs.some((q) => q.id.startsWith('u_')) ? `${link}&my=1` : link;
}
