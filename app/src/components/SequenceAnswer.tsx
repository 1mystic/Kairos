import type { PublicQuestion, Question } from '@kairos/core';
import { CheckIcon, CloseIcon } from './icons';
import { ContentHtml } from './QuestionView';

export interface SequenceAnswerProps {
  question: Question | PublicQuestion;
  /** ORDER: keys in the order tapped. PAIRS: one key per left item, '' = not chosen yet. */
  value: readonly string[];
  /** absent = read-only */
  onChange?: ((keys: string[]) => void) | undefined;
  /** the correct sequence, once it may be shown */
  answer?: readonly string[] | undefined;
}

/** Answer input for ORDER (tap the items in order) and PAIRS (pick a letter for each numbered item). Works by tap, mouse and keyboard. */
export function SequenceAnswer(p: SequenceAnswerProps) {
  return p.question.type === 'PAIRS' ? <Pairs {...p} /> : <Order {...p} />;
}

function Verdict({ ok, right }: { ok: boolean; right: string }) {
  return ok
    ? <span className="chip chip-good shrink-0"><CheckIcon width={14} height={14} />Correct</span>
    : <span className="chip chip-bad shrink-0"><CloseIcon width={14} height={14} />{right}</span>;
}

function Order({ question: q, value, onChange, answer }: SequenceAnswerProps) {
  const opts = q.options ?? [];
  // once checked, show the right order top to bottom
  const rows = answer ? answer.map((k) => opts.find((o) => o.key === k)!).filter(Boolean) : opts;
  const tap = (k: string) => onChange?.(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="stack-label" role="group" aria-label="Put these in order">
      {!answer && <p className="text-small text-slate">Tap the items in order, first to last. Tap one again to take it out.</p>}
      {rows.map((o, i) => {
        const at = value.indexOf(o.key);
        const ok = answer ? at === i : false;
        const inner = (
          <>
            <span aria-hidden="true" className="opt-key">{answer ? i + 1 : at >= 0 ? at + 1 : ''}</span>
            <ContentHtml markdown={o.text} className="min-w-0 flex-1 text-left" />
            {answer && value.length > 0 && <Verdict ok={ok} right={at >= 0 ? `You put it ${at + 1}` : 'Not placed'} />}
          </>
        );
        const cls = `opt${at >= 0 && !answer ? ' opt-on' : ''}${answer && value.length ? (ok ? ' opt-right' : ' opt-wrong') : ''}`;
        return onChange ? (
          <button key={o.key} type="button" className={`${cls} opt-live`} aria-pressed={at >= 0} aria-label={`${at >= 0 ? `Place ${at + 1}: ` : ''}${o.text}`} onClick={() => tap(o.key)}>{inner}</button>
        ) : (
          <div key={o.key} className={cls}>{inner}</div>
        );
      })}
    </div>
  );
}

function Pairs({ question: q, value, onChange, answer }: SequenceAnswerProps) {
  const opts = q.options ?? [];
  const lefts = q.lefts ?? [];
  const pick = (i: number, k: string) => {
    const cur = lefts.map((_, j) => value[j] ?? '');
    const next = cur.map((x, j) => (j === i ? (x === k ? '' : k) : x === k ? '' : x)); // a letter belongs to one item only
    onChange?.(next);
  };
  return (
    <div className="pairs">
      <div className="stack-label" role="group" aria-label="Items to match">
        {lefts.map((l, i) => {
          const mine = value[i] ?? '';
          const ok = answer ? answer[i] === mine : false;
          return (
            <div key={l} className={`pair-row${answer && value.length ? (ok ? ' opt-right' : ' opt-wrong') : ''}`}>
              <div className="row-between">
                <span className="flex min-w-0 flex-1 gap-s2"><span className="font-semibold tabular">{i + 1}.</span><ContentHtml markdown={l} className="min-w-0 flex-1" /></span>
                {answer && <Verdict ok={ok} right={`Answer ${answer[i]}`} />}
              </div>
              <div className="row-inline" role="radiogroup" aria-label={`Match for item ${i + 1}`}>
                {opts.map((o) => (
                  <button key={o.key} type="button" role="radio" aria-checked={mine === o.key} aria-label={`${o.key}: ${o.text}`} disabled={!onChange} className="pair-key" onClick={() => pick(i, o.key)}>{o.key}</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <ul className="stack-label" aria-label="Choices">
        {opts.map((o) => (
          <li key={o.key} className="flex gap-s3"><span className="opt-key" aria-hidden="true">{o.key}</span><ContentHtml markdown={o.text} className="min-w-0 flex-1" /></li>
        ))}
      </ul>
    </div>
  );
}
