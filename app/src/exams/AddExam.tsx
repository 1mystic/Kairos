import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { AlertIcon, CloseIcon } from '../components/icons';
import { Banner, Button, Card, Columns, IconButton, LinkButton, Page, PageHeader, PageSkeleton, Section } from '../components/ui';
import { useExamCalendar } from '../config';
import { prettyDate } from '../onboarding/calendarData';
import { emptyDraft, examErrors, examsOk, toProfiles, type ExamDraft } from '../onboarding/draft';
import { ExamCards, SittingBlock, togglePick } from '../onboarding/ExamChooser';
import { planDate } from '../onboarding/profileModel';
import { examLabel } from '../plan/syllabus';
import { MAX_PROFILES, addProfile } from './model';
import { useActiveExam } from './useActiveExam';
import './exams.css';

/** What the summary says under a picked exam. */
function pickWords(p: ExamDraft, error: string | undefined): string {
  if (p.none) return 'No date yet';
  if (error || !p.date) return 'Needs a date';
  return prettyDate(p.date, true);
}

/**
 * `/exams/add`: pick exams that are not chosen yet, set a date for each, save them all in ONE profile write.
 * The active exam stays as it is; "Make active" on `/exams` (or the switcher) changes it.
 */
export function AddExamPage({ today: todayProp }: { today?: string } = {}) {
  const today = todayProp ?? planDate(new Date());
  const nav = useNavigate();
  const { calendar } = useExamCalendar();
  const { loading, state, commit } = useActiveExam(today);
  const [picks, setPicks] = useState<ExamDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  if (loading) return <PageSkeleton cards={4} cols={2} />;
  if (state.profiles.length === 0) return <Navigate to="/onboarding" replace />;

  const taken = state.profiles.map((p) => p.exam);
  const slots = MAX_PROFILES - taken.length;
  const draft = { ...emptyDraft(), picks };
  const errors = examErrors(draft, today);
  const ok = examsOk(draft, today);
  const full = picks.length >= slots;
  const toggle = (id: string) => setPicks(togglePick(picks, id, calendar, slots));

  const save = async () => {
    if (!ok) return;
    setBusy(true);
    setErr(undefined);
    try {
      let next = state;
      for (const p of toProfiles(draft)) next = addProfile(next, p);
      await commit(next);
      nav('/exams');
    } catch {
      setErr('We could not save that. Your choices are still here; try again.');
      setBusy(false);
    }
  };

  const header = (
    <PageHeader
      title="Add an exam"
      subtitle="Each exam keeps its own date and plan. Your active exam stays the same until you switch."
      actions={<LinkButton to="/exams" variant="secondary">Back to your exams</LinkButton>}
    />
  );
  if (slots <= 0) {
    return (
      <Page>
        {header}
        <Banner tone="accent" icon={<AlertIcon className="shrink-0" />}>You are already preparing for the most exams we can track ({MAX_PROFILES}). Remove one first.</Banner>
      </Page>
    );
  }

  const summary = (
    <Card as="section" aria-label="Your selection">
      <div className="row-between">
        <h2 className="text-h3">Your selection</h2>
        <span className="text-small text-slate tabular">{picks.length} of {slots}</span>
      </div>
      {picks.length === 0 ? (
        <p className="text-small text-slate" role="status">Choose at least one exam to continue.</p>
      ) : (
        <ul className="exam-picks">
          {picks.map((p) => (
            <li key={p.exam}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{examLabel(p.exam)}</span>
                <span className="block text-small text-slate tabular">{pickWords(p, errors[p.exam])}</span>
              </span>
              <IconButton variant="ghost" className="btn-quiet" label={`Take ${examLabel(p.exam)} out`} onClick={() => toggle(p.exam)}><CloseIcon width={20} height={20} /></IconButton>
            </li>
          ))}
        </ul>
      )}
      {full && <p className="text-small text-slate" role="status">That is the most you can add: Kairos tracks up to {MAX_PROFILES} exams.</p>}
      {err && <Banner tone="bad" role="alert" icon={<AlertIcon className="shrink-0" />}>{err}</Banner>}
      <Button block loading={busy} disabled={!ok} onClick={() => void save()}>{picks.length > 1 ? `Add ${picks.length} exams` : 'Add exam'}</Button>
    </Card>
  );

  return (
    <Page>
      {header}
      <Columns side={summary}>
        <Section title="Choose exams">
          <ExamCards adding selected={picks.map((p) => p.exam)} exclude={taken} full={full} onToggle={toggle} />
        </Section>
        {picks.length > 0 && (
          <Section title={picks.length > 1 ? 'Set the dates' : 'Set the date'}>
            {picks.map((p) => (
              <Card key={p.exam} as="section" aria-label={`${examLabel(p.exam)} date`}>
                <h3 className="text-h3">{examLabel(p.exam)}</h3>
                <SittingBlock value={p} onChange={(v) => setPicks(picks.map((x) => (x.exam === p.exam ? v : x)))} today={today} error={errors[p.exam]} />
              </Card>
            ))}
          </Section>
        )}
      </Columns>
    </Page>
  );
}
