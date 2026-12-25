import { useMemo } from 'react';
import { Button, Card, CardGrid, EmptyState, LinkButton, Page, PageHeader, PageSkeleton, ProgressBar, Section } from '../components/ui';
import { useLoaded } from '../notes/data';
import { examLabel } from '../plan/syllabus';
import { loadQIndex, type QIndex } from '../saved/qindex';
import { useDocumentTitle } from '../shell/useDocumentTitle';
import { useStore, type SessionDoc } from '../store';
import { idsLink } from './links';
import { REVIEW_SIZE, byFormat, lastDays, reviewState } from './model';
import './review.css';

const n = (x: number, w: string) => `${x} ${w}${x === 1 ? '' : 's'}`;

/** `/review`: questions that are due again, flagged ones, and how each format is going. Reads past sessions only; writes nothing. */
export function ReviewPage() {
  useDocumentTitle('Review');
  const store = useStore();
  const { data, error, retry } = useLoaded(async () => {
    const [sessions, index] = await Promise.all([store.listSessions({ limit: 200 }), loadQIndex()]);
    return { sessions, index };
  }, 'review');
  if (error) return <Page width="reading"><EmptyState title="Could not load your review" action={<Button onClick={retry}>Try again</Button>}>Check your connection, then try again.</EmptyState></Page>;
  if (!data) return <PageSkeleton cards={3} />;
  return <ReviewView {...data} now={Date.now()} />;
}

export function ReviewView({ sessions, index, now }: { sessions: SessionDoc[]; index: QIndex; now: number }) {
  const st = useMemo(() => reviewState(sessions, index, now), [sessions, index, now]);
  const days = useMemo(() => lastDays(sessions, now), [sessions, now]);
  const formats = useMemo(() => byFormat(sessions), [sessions]);
  const exams = Object.keys(st.due);
  const flagged = Object.entries(st.flagged);
  const max = Math.max(1, ...days.map((d) => d.n));
  const total = days.reduce((a, d) => a + d.n, 0);
  return (
    <Page width="app">
      <PageHeader title="Review" subtitle="Questions you missed come back straight away. Ones you got right return after 1, 3, 7, 16 and 35 days." />
      {exams.length === 0 ? (
        <EmptyState title="Nothing due right now" action={<LinkButton to="/practice">Practise something new</LinkButton>}>
          {st.later > 0 ? `${n(st.later, 'question')} will come back later.` : 'Finish a practice session and its questions will be scheduled here.'}
        </EmptyState>
      ) : (
        <Section title="Due now" aside={st.later > 0 ? <span className="text-small text-slate tabular">{st.later} scheduled for later</span> : undefined}>
          <CardGrid cols={2}>
            {exams.map((e) => {
              const list = st.due[e]!;
              return (
                <Card key={e} tone="primary">
                  <div className="stack-text">
                    <span className="text-h3">{examLabel(e)}</span>
                    <span className="text-small text-slate tabular">{n(list.length, 'question')} due{st.wrong[e] ? `, ${st.wrong[e]} missed last time` : ''}</span>
                  </div>
                  <LinkButton to={idsLink(e, list.slice(0, REVIEW_SIZE))}>Review {Math.min(REVIEW_SIZE, list.length)}</LinkButton>
                </Card>
              );
            })}
          </CardGrid>
        </Section>
      )}
      {flagged.length > 0 && (
        <Section title="Flagged">
          <CardGrid cols={2}>
            {flagged.map(([e, list]) => (
              <Card key={e}>
                <div className="stack-text"><span className="text-h3">{examLabel(e)}</span><span className="text-small text-slate tabular">{n(list.length, 'question')} you flagged</span></div>
                <LinkButton variant="secondary" to={idsLink(e, list.slice(0, REVIEW_SIZE))}>Practise flagged</LinkButton>
              </Card>
            ))}
          </CardGrid>
        </Section>
      )}
      {total > 0 && (
        <CardGrid cols={2}>
          <Card as="section" aria-label="Last 14 days">
            <div className="row-between"><h2 className="text-h3">Last 14 days</h2><span className="text-small text-slate tabular">{n(total, 'question')}</span></div>
            <ol className="rv-days">
              {days.map((d) => {
                const label = new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                return <li key={d.day} title={`${label}: ${d.n}`}><span className="rv-bar" style={{ height: `${Math.round((d.n / max) * 100)}%` }} aria-hidden="true" /><span className="sr-only">{label}: {n(d.n, 'question')}</span></li>;
              })}
            </ol>
            <LinkButton size="sm" variant="ghost" to="/analysis">Full analysis</LinkButton>
          </Card>
          {formats.length > 0 && (
            <Card as="section" aria-label="Accuracy by format">
              <h2 className="text-h3">Accuracy by format</h2>
              <ul className="stack-card">
                {formats.map((f) => (
                  <li key={f.type} className="stack-text">
                    <span className="row-between text-small"><span>{f.label}</span><span className="text-slate tabular">{f.right} of {f.n}</span></span>
                    <ProgressBar value={f.right} max={f.n} label={`${f.label}: ${Math.round((f.right / f.n) * 100)}% right`} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </CardGrid>
      )}
    </Page>
  );
}
