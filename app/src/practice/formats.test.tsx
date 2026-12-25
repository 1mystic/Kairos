import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { KairosEvent, Question } from '@kairos/core';
import { QuestionView } from '../components/QuestionView';
import { createMemoryBuffer } from './buffer';
import { SessionRunner } from './SessionRunner';
import { buildReview, commitSession, correctAnswerText, givenText, isComplete, keysToValue } from './finish';
import { buildQueue } from './queue';
import { fakeStore, mkQ } from './fixtures.test-util';

vi.mock('../components/AiNotePanel', () => ({ AiHelp: () => null }));

const tax = { subject: 'STA', chapter: 'STA.A', topics: ['STA.A.T01'] };
const options = ['A', 'B', 'C'].map((key) => ({ key, text: `text ${key}` }));
const order = mkQ('o', { type: 'ORDER', options, answer: { keys: ['C', 'A', 'B'] }, tax });
const pairs = mkQ('p', { type: 'PAIRS', lefts: ['first', 'second'], options: options.slice(0, 2), answer: { keys: ['B', 'A'] }, tax });
const fill = mkQ('f', { type: 'FILL', options: undefined, answer: { texts: ['Bayes, Thomas', 'Bayes'] }, tax });
const write = mkQ('w', { type: 'WRITE', options: undefined, answer: undefined, points: ['point one'], tax });

function run(q: Question) {
  const onFinish = vi.fn<(r: { events: KairosEvent[] }) => void>();
  render(<SessionRunner questions={[q]} base={{ id: 's', startedAt: 0, exam: 'STATS', chapter: 'STA.A', chapters: ['STA.A'], mode: 'relaxed', size: 1, seed: 1 }} buffer={createMemoryBuffer()} onFinish={onFinish} />);
  return onFinish;
}
const check = () => screen.getByRole('button', { name: 'Check' });

describe('answer text helpers', () => {
  it('keeps the order of a sequence and sorts a set', () => {
    expect(keysToValue('ORDER', ['C', 'A'])).toBe('C,A');
    expect(keysToValue('PAIRS', ['', ''])).toBe('');
    expect(keysToValue('MSQ', ['C', 'A'])).toBe('A,C');
  });
  it('knows when every place is filled', () => {
    expect(isComplete(order, 'C,A')).toBe(false);
    expect(isComplete(order, 'C,A,B')).toBe(true);
    expect(isComplete(pairs, 'B,')).toBe(false);
    expect(isComplete(pairs, 'B,A')).toBe(true);
    expect(isComplete(fill, 'x')).toBe(true);
  });
  it('words answers the way the student sees them', () => {
    expect(correctAnswerText(pairs)).toBe('1-B, 2-A');
    expect(givenText(pairs, 'A,B')).toBe('1-A, 2-B');
    expect(correctAnswerText(fill)).toBe('Bayes, Thomas');
  });
});

describe('new formats in the session runner', () => {
  it('ORDER: tap in order, tap again to remove, check, commit', async () => {
    const onFinish = run(order);
    const btn = (k: string) => screen.getByRole('button', { name: new RegExp(`text ${k}$`) });
    await userEvent.click(btn('A'));
    await userEvent.click(btn('A'));
    for (const k of ['C', 'A']) await userEvent.click(btn(k));
    expect(check()).toBeDisabled();
    await userEvent.click(btn('B'));
    await userEvent.click(check());
    expect(screen.getByTestId('feedback')).toHaveTextContent('Correct.');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const { store, sessions } = fakeStore();
    await commitSession(store, { id: 's', startedAt: 0, endedAt: 1, exam: 'STATS', chapter: 'STA.A', chapters: ['STA.A'], mode: 'relaxed' }, { events: onFinish.mock.calls[0]![0].events, questions: [order], reasons: {} });
    expect(sessions[0]!.outcome).toEqual({ right: ['o'], wrong: [], types: { ORDER: [1, 1] } });
    expect(buildReview(sessions[0]!.events as KairosEvent[], [order], {})[0]).toMatchObject({ given: 'C,A,B', outcome: 'correct' });
  });
  it('PAIRS: a letter moves from one item to another', async () => {
    run(pairs);
    const row = (n: number) => screen.getByRole('radiogroup', { name: `Match for item ${n}` });
    await userEvent.click(within(row(1)).getByRole('radio', { name: /^A/ }));
    await userEvent.click(within(row(2)).getByRole('radio', { name: /^A/ }));
    expect(within(row(1)).getByRole('radio', { name: /^A/ })).not.toBeChecked();
    expect(check()).toBeDisabled();
    await userEvent.click(within(row(1)).getByRole('radio', { name: /^B/ }));
    await userEvent.click(check());
    expect(screen.getByTestId('feedback')).toHaveTextContent('Correct.');
  });
  it('FILL: commas in the answer survive and typing logs one save, not one event per key', async () => {
    const onFinish = run(fill);
    await userEvent.type(screen.getByLabelText('Your answer'), 'bayes, thomas');
    await userEvent.click(check());
    expect(screen.getByTestId('feedback')).toHaveTextContent('Correct.');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onFinish.mock.calls[0]![0].events.filter((e) => e.a === 'select' || e.a === 'save')).toHaveLength(1);
  });
  it('WRITE: draft, model points, self-mark; Enter in the draft does not move on; the draft is never in the events', async () => {
    const onFinish = run(write);
    const box = screen.getByLabelText('Your answer');
    await userEvent.type(box, 'my private draft');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.queryByText('point one')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show model points' }));
    expect(screen.getByText('point one')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'I got it right' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
    const { events } = onFinish.mock.calls[0]![0];
    expect(JSON.stringify(events)).not.toContain('private');
    const { store, sessions, states } = fakeStore() as ReturnType<typeof fakeStore> & { states?: unknown };
    void states;
    await commitSession(store, { id: 's', startedAt: 0, endedAt: 1, exam: 'STATS', chapter: 'STA.A', chapters: ['STA.A'], mode: 'relaxed' }, { events, questions: [write], reasons: {} });
    expect(sessions[0]!.outcome).toEqual({ right: ['w'], wrong: [], types: { WRITE: [1, 1] } });
    expect((sessions[0]!.summary as { n: number }).n).toBe(0); // never scored
  });
});

describe('question view shows the answer of each format', () => {
  it('ORDER and PAIRS mark the misplaced items', () => {
    const { rerender } = render(<QuestionView question={order} variant="review" showSolution selected={['A', 'C', 'B']} />);
    expect(screen.getByText('You put it 2')).toBeInTheDocument();
    rerender(<QuestionView question={pairs} variant="review" showSolution selected={['A', 'B']} />);
    expect(screen.getByText('Answer B')).toBeInTheDocument();
  });
  it('an interactive ORDER is controlled by its parent', async () => {
    const C = () => { const [v, set] = useState<string[]>([]); return <QuestionView question={order} selected={v} onSelect={set} />; };
    render(<C />);
    await userEvent.click(screen.getByRole('button', { name: 'text B' }));
    expect(screen.getByRole('button', { name: 'Place 1: text B' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('queue filters', () => {
  const pool = [order, pairs, fill, write, mkQ('z', { tax: { subject: 'STA', chapter: 'STA.A', topics: ['STA.A.T02'] } })];
  const ids = (o: object) => buildQueue(pool, { size: 10, seed: 1, ...o }).questions.map((q) => q.id).sort();
  it('leaves written answers out unless asked for by type', () => {
    expect(ids({})).toEqual(['f', 'o', 'p', 'z']);
    expect(ids({ types: new Set(['WRITE']) })).toEqual(['w']);
  });
  it('filters by type and topic', () => {
    expect(ids({ types: new Set(['ORDER', 'FILL']) })).toEqual(['f', 'o']);
    expect(ids({ topics: new Set(['STA.A.T02']) })).toEqual(['z']);
  });
});
