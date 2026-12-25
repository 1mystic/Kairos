import {
  isSequenceType,
  applySession,
  attemptsFromEvents,
  behaviourLabels,
  emptyMastery,
  evaluateDetailed,
  guardSize,
  summarizeSession,
  type Attempt,
  type BehaviourLabel,
  type KairosEvent,
  type MasteryDoc,
  type Question,
  type Response,
  type SessionSummary,
} from '@kairos/core';
import type { SessionDoc, UserStore } from '../store';
import { isSelfCheck } from './queue';
import { lastAnswer } from './recorder';

// ---------------------------------------------------------------- reasons

export const REASON_CHIPS = [
  { id: 'silly', label: 'Silly mistake', behaviour: 'silly_mistake' },
  { id: 'concept', label: "Didn't know the concept", behaviour: 'concept_gap' },
  { id: 'guessed', label: 'Guessed', behaviour: 'guess_careless' },
  { id: 'time', label: 'Ran out of time', behaviour: 'time_sink' },
  { id: 'misread', label: 'Misread', behaviour: 'silly_mistake' },
] as const;
export type ReasonId = (typeof REASON_CHIPS)[number]['id'];

/** Chip id -> core behaviour label (Misread and Silly mistake share a label; the raw chip is kept in the session doc). */
export function reasonLabel(id: string): BehaviourLabel | undefined {
  return REASON_CHIPS.find((c) => c.id === id)?.behaviour;
}

export function reasonsToLabels(reasons: Record<string, string>): Record<string, BehaviourLabel> {
  const out: Record<string, BehaviourLabel> = {};
  for (const [q, id] of Object.entries(reasons)) {
    const l = reasonLabel(id);
    if (l) out[q] = l;
  }
  return out;
}

/** Plain-words label shown on the summary. */
export const LABEL_WORDS: Record<BehaviourLabel, string> = {
  guess_careless: 'Careless guess',
  concept_gap: 'Concept gap',
  fluency: 'Needs speed practice',
  overthinking: 'Changed a right answer',
  silly_mistake: 'Silly mistake',
  strategy: 'Skipped an easy one',
  time_sink: 'Took too long',
};

// ---------------------------------------------------------------- answers

/** Chosen option keys as stored in event `v`: joined by commas, sorted unless the order is the answer (ORDER, PAIRS). '' when nothing is placed. */
export function keysToValue(type: string | undefined, keys: readonly string[]): string {
  if (isSequenceType(type)) return keys.every((k) => k === '') ? '' : keys.join(',');
  return [...keys].sort().join(',');
}

/** True when the student has filled every place the question needs, so it can be checked. */
export function isComplete(q: Question, v: string): boolean {
  if (v.trim() === '') return false;
  if (!isSequenceType(q.type)) return true;
  const keys = v.split(',');
  return keys.length === (q.type === 'PAIRS' ? (q.lefts?.length ?? 0) : (q.options?.length ?? 0)) && keys.every((k) => k !== '');
}

export function valueToResponse(q: Question, v: string): Response {
  return q.answer && 'keys' in q.answer ? { keys: v === '' ? [] : v.split(',') } : { value: v };
}

export type Check = { verdict: 'correct' | 'wrong' | 'blank' | 'partial' };

/** Check one response with core scoring (numeric tolerance, INT exact, MSQ set match). */
export function checkAnswer(q: Question, r: Response | null): Check['verdict'] {
  return evaluateDetailed(q, r).verdict;
}

/** Keys as the student reads them: "A, C" for a choice, "C, A, B" for an order, "1-B, 2-A" for pairs. */
export function keysText(q: Pick<Question, 'type'>, keys: readonly string[]): string {
  return q.type === 'PAIRS' ? keys.map((k, i) => `${i + 1}-${k || '?'}`).join(', ') : keys.join(', ');
}

/** The student's stored answer in the same words as `correctAnswerText`. */
export const givenText = (q: Question, v: string): string => (q.answer && 'keys' in q.answer && v ? keysText(q, v.split(',')) : v);

export function correctAnswerText(q: Question): string {
  const a = q.answer;
  if (!a) return '';
  if ('texts' in a) return a.texts[0]!;
  if ('keys' in a) return keysText(q, a.keys);
  if ('value' in a) return `${a.value}${a.tol ? ` (within ${a.tol})` : ''}`;
  return `${a.range[0]} to ${a.range[1]}`;
}

// ---------------------------------------------------------------- finishing

export interface FinishInput {
  events: KairosEvent[];
  questions: Question[];
  /** raw chip ids by question id */
  reasons: Record<string, string>;
  /** existing state/mastery doc, if any */
  mastery: MasteryDoc | null | undefined;
  now: number;
}
export interface SelfCheckTally {
  /** questions the student self-graded */
  n: number;
  right: number;
}
export interface FinishResult {
  summary: SessionSummary;
  /** self-checked questions: logged in events, never scored or fed into mastery */
  selfChecked: SelfCheckTally;
  attempts: Attempt[];
  mastery: MasteryDoc;
}

export const SELF_RIGHT = 'self:right';
export const SELF_WRONG = 'self:wrong';

/** Splits out self-check questions (no answer key) and their events. */
export function splitSelfCheck(events: KairosEvent[], questions: Question[]) {
  const selfIds = new Set(questions.filter(isSelfCheck).map((q) => q.id));
  return {
    selfIds,
    scored: questions.filter((q) => !selfIds.has(q.id)),
    scoredEvents: events.filter((e) => !selfIds.has(e.q)),
    selfEvents: events.filter((e) => selfIds.has(e.q)),
  };
}

export function tallySelfCheck(selfEvents: KairosEvent[]): SelfCheckTally {
  const last = new Map<string, string>();
  for (const e of [...selfEvents].sort((a, b) => a.t - b.t)) if (e.a === 'save') last.set(e.q, e.v ?? '');
  const graded = [...last.values()].filter((v) => v === SELF_RIGHT || v === SELF_WRONG);
  return { n: graded.length, right: graded.filter((v) => v === SELF_RIGHT).length };
}

/**
 * Pure: summary + updated mastery doc (size-guarded). No I/O.
 * Self-check questions are removed before scoring, so they never reach summary, attempts or mastery.
 */
export function finishSession(input: FinishInput): FinishResult {
  const labels = reasonsToLabels(input.reasons);
  const { scored, scoredEvents, selfEvents } = splitSelfCheck(input.events, input.questions);
  const summary = summarizeSession(scoredEvents, scored, { reasons: labels });
  const attempts = attemptsFromEvents(scoredEvents, scored, { reasons: labels });
  const prev = input.mastery ?? emptyMastery();
  const next = guardSize(applySession(prev, attempts, scored, input.now));
  return { summary, selfChecked: tallySelfCheck(selfEvents), attempts, mastery: next };
}

/** A question from the student's own uploads. */
export const isMine = (q: Pick<Question, 'id'> & { source?: { kind?: string } }): boolean =>
  q.source?.kind === 'user' || q.id.startsWith('u_');

/**
 * What the review schedule and the format breakdown need, kept in the session doc itself so it costs no extra write:
 * right / wrong question ids (self-graded ones included) and [right, answered] per question type.
 */
export interface SessionOutcome {
  right: string[];
  wrong: string[];
  types: Record<string, [number, number]>;
}
export function outcomeOf(attempts: readonly Attempt[], data: { events: KairosEvent[]; questions: Question[] }): SessionOutcome {
  const typeOf = new Map(data.questions.map((q) => [q.id, q.type]));
  const out: SessionOutcome = { right: [], wrong: [], types: {} };
  const put = (id: string, ok: boolean) => {
    (ok ? out.right : out.wrong).push(id);
    const t = (out.types[typeOf.get(id) ?? 'SCQ'] ??= [0, 0]);
    if (ok) t[0]++;
    t[1]++;
  };
  for (const a of attempts) if (!a.skipped) put(a.q, a.correct);
  const { selfIds, selfEvents } = splitSelfCheck(data.events, data.questions);
  for (const id of selfIds) {
    const v = lastAnswer(selfEvents, id);
    if (v === SELF_RIGHT || v === SELF_WRONG) put(id, v === SELF_RIGHT);
  }
  return out;
}

export interface SessionMeta {
  id: string;
  startedAt: number;
  endedAt: number;
  exam: string;
  chapter: string;
  chapters: string[];
  mode: 'timed' | 'relaxed';
  sourceIds?: string[];
  /** which of the session's questions came from the student's own bank */
  my?: 'only' | '1';
  selfCheck?: boolean;
}

/**
 * The two writes of a practice session, in order: one `addSession`, then one `putState('mastery')`.
 * A mastery failure never loses the session (it is already stored); the error is returned.
 */
export async function commitSession(
  store: UserStore,
  meta: SessionMeta,
  data: { events: KairosEvent[]; questions: Question[]; reasons: Record<string, string> },
): Promise<{ result: FinishResult; masteryError?: unknown }> {
  const existing = (await store.getState('mastery').catch(() => null)) as MasteryDoc | null;
  const result = finishSession({ ...data, mastery: existing, now: meta.endedAt });
  const doc: SessionDoc = {
    ...meta,
    ctx: 'practice',
    summary: {
      ...result.summary,
      selfChecked: result.selfChecked.n,
      selfRight: result.selfChecked.right,
      fromMine: data.questions.filter((q) => isMine(q)).length,
    },
    events: data.events,
    qids: data.questions.map((q) => q.id),
    outcome: outcomeOf(result.attempts, data),
    reasons: data.reasons,
  };
  await store.addSession(doc);
  try {
    await store.putState('mastery', result.mastery);
    return { result };
  } catch (e) {
    return { result, masteryError: e };
  }
}

// ---------------------------------------------------------------- review rows

export interface ReviewRow {
  q: Question;
  attempt: Attempt;
  /** the answer the student gave ('' when skipped) */
  given: string;
  outcome: 'correct' | 'wrong' | 'skipped';
  labels: BehaviourLabel[];
}

/** Per-question rows for the summary page, rebuilt from the stored events (self-checked ones excluded). */
export function buildReview(
  events: KairosEvent[],
  questions: Question[],
  reasons: Record<string, string>,
): ReviewRow[] {
  const { scored, scoredEvents } = splitSelfCheck(events, questions);
  events = scoredEvents;
  questions = scored;
  const byId = new Map(questions.map((q) => [q.id, q]));
  const labels = reasonsToLabels(reasons);
  const finals = new Map<string, string>();
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (e.a === 'save') finals.set(e.q, e.v ?? '');
    else if (e.a === 'clear') finals.delete(e.q);
  }
  return attemptsFromEvents(events, questions, { reasons: labels }).map((attempt) => ({
    q: byId.get(attempt.q)!,
    attempt,
    given: finals.get(attempt.q) ?? '',
    outcome: attempt.skipped ? 'skipped' : attempt.correct ? 'correct' : 'wrong',
    labels: behaviourLabels(attempt),
  }));
}

/** One calm sentence for the top of the summary. */
export function takeaway(s: SessionSummary): string {
  if (s.n === 0) return 'Nothing answered this time. Whenever you are ready, we will pick it up.';
  const top = Object.entries(s.labels).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
  if (s.accuracy >= 0.8) return 'Solid session. Keep this chapter warm and move on to something newer.';
  if (top) {
    const l = top[0] as BehaviourLabel;
    if (l === 'concept_gap') return 'A few ideas need another look. Review the mistakes, then try again tomorrow.';
    if (l === 'guess_careless') return 'Several quick guesses. Slowing down on the first read will pay off.';
    if (l === 'silly_mistake') return 'Mostly small slips, not gaps. A quick re-read before checking helps.';
    if (l === 'fluency') return 'You know these. More reps will make them faster.';
    if (l === 'time_sink') return 'Some questions took very long. Try moving on sooner and coming back.';
  }
  return 'Good effort. Reviewing the mistakes now is the quickest way to make them stick.';
}
