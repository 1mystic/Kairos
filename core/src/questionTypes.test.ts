import { describe, expect, it } from 'vitest';
import { nextDiagnosticItem } from './gen/diagnostic';
import { questionSchema, stripAnswer, type Question } from './question';
import { evaluateResponse, normalizeText, parseNumeric } from './scoring';

const q = (over: Partial<Question>): Question => ({ id: 'q1', type: 'SCQ', stem: 's', ...over }) as Question;
const opts = ['A', 'B', 'C'].map((key) => ({ key, text: `t${key}` }));
const order = q({ type: 'ORDER', options: opts, answer: { keys: ['C', 'A', 'B'] } });
const pairs = q({ type: 'PAIRS', lefts: ['x', 'y'], options: opts, answer: { keys: ['B', 'A'] } });
const fill = q({ type: 'FILL', answer: { texts: ['Excess-3', 'XS3'] } });

describe('new question types', () => {
  it('TF works like a single choice', () => {
    const tf = q({ type: 'TF', options: [{ key: 'A', text: 'True' }, { key: 'B', text: 'False' }], answer: { keys: ['B'] } });
    expect(questionSchema.safeParse(tf).success).toBe(true);
    expect(evaluateResponse(tf, { keys: ['B'] })).toBe('correct');
    expect(evaluateResponse(tf, { keys: ['A'] })).toBe('wrong');
  });
  it('ORDER and PAIRS compare the sequence, not the set', () => {
    expect(evaluateResponse(order, { keys: ['C', 'A', 'B'] })).toBe('correct');
    expect(evaluateResponse(order, { keys: ['A', 'B', 'C'] })).toBe('wrong');
    expect(evaluateResponse(order, { keys: ['', '', ''] })).toBe('blank');
    expect(evaluateResponse(order, { value: 'C' })).toBe('wrong');
    expect(evaluateResponse(pairs, { keys: ['B', 'A'] })).toBe('correct');
    expect(evaluateResponse(pairs, { keys: ['B', ''] })).toBe('wrong');
  });
  it('FILL ignores case, spaces and punctuation', () => {
    for (const v of ['excess 3', 'EXCESS-3', 'xs3']) expect(evaluateResponse(fill, { value: v })).toBe('correct');
    expect(evaluateResponse(fill, { value: 'gray' })).toBe('wrong');
    expect(evaluateResponse(fill, { value: '  ' })).toBe('blank');
    expect(evaluateResponse(fill, { keys: [] })).toBe('blank');
    expect(evaluateResponse(fill, { keys: ['A'] })).toBe('wrong');
    expect(normalizeText('&&')).toBe('&&'); // symbol-only answers do not all collapse to ''
    expect(normalizeText('हिन्दी ')).toBe('हिन्दी');
  });
  it('numbers accept fractions, commas and typographic minus', () => {
    expect(parseNumeric('3/4')).toBe(0.75);
    expect(parseNumeric('−1,200.5')).toBe(-1200.5);
    expect(parseNumeric('1/0')).toBeNaN();
    expect(parseNumeric('')).toBeNaN();
    const n = q({ type: 'NVQ', answer: { value: 0.75, tol: 0.001 } });
    expect(evaluateResponse(n, { value: '3/4' })).toBe('correct');
  });
  it.each([
    ['PAIRS without lefts', { ...pairs, lefts: undefined }],
    ['PAIRS with a missing key', { ...pairs, answer: { keys: ['B'] } }],
    ['ORDER with a repeated key', { ...order, answer: { keys: ['A', 'A', 'B'] } }],
    ['ORDER with an unknown key', { ...order, answer: { keys: ['A', 'B', 'Z'] } }],
    ['ORDER with a number', { ...order, answer: { value: 1 } }],
    ['FILL with keys', { ...fill, answer: { keys: ['A'] } }],
    ['SCQ with texts', q({ options: opts, answer: { texts: ['a'] } })],
    ['WRITE with an answer', q({ type: 'WRITE', answer: { keys: ['A'] } })],
  ])('schema rejects %s', (_n, bad) => expect(questionSchema.safeParse(bad).success).toBe(false));
  it('schema accepts the valid ones and stripAnswer hides model points', () => {
    const write = q({ type: 'WRITE', points: ['p'] });
    for (const ok of [order, pairs, fill, write]) expect(questionSchema.safeParse(ok).success).toBe(true);
    expect(stripAnswer(write)).not.toHaveProperty('points');
  });
  it('the diagnostic never picks a type its screen cannot show', () => {
    const tax = { subject: 'S', chapter: 'S.A' };
    const r = nextDiagnosticItem({ studiedChapters: ['S.A'], bank: [{ ...order, tax }, { ...fill, id: 'q2', tax }], answered: [], theta: {} });
    expect(r).toEqual({ done: true, reason: 'exhausted' });
  });
});
