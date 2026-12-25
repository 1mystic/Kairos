import { useRef, useState } from 'react';
import { AlertIcon, CalendarIcon, CheckIcon, TrashIcon } from '../components/icons';
import { Banner, Button, Card, Chip, EmptyState, IconButton, LinkButton, Modal, Page, PageHeader, PageSkeleton, Section } from '../components/ui';
import { entriesFor, prettyDate } from '../onboarding/calendarData';
import { examErrors, emptyDraft, type ExamDraft } from '../onboarding/draft';
import { SittingBlock } from '../onboarding/ExamChooser';
import { planDate } from '../onboarding/profileModel';
import { useExamCalendar } from '../config';
import { EXAM_LONG_NAMES, isInterviewExam } from '../practice/taxonomy';
import { examLabel } from '../plan/syllabus';
import { MAX_PROFILES, canAddProfile, daysWords, profileDaysLeft, removeProfile, sortProfiles, updateProfile, type ExamProfile } from './model';
import { useActiveExam } from './useActiveExam';
import './exams.css';

const draftOf = (p: ExamProfile): ExamDraft => (p.kind === 'none' ? { exam: p.exam, sel: 0, date: '', none: true } : { exam: p.exam, sel: p.kind === 'calendar' ? p.session ?? 1 : 0, date: p.date ?? '' });

/** The profile patch a sitting block result stands for. */
export function patchFromDraft(x: ExamDraft): Pick<ExamProfile, 'kind' | 'session' | 'date'> {
  if (x.none) return { kind: 'none', date: null };
  if (x.sel > 0) return { kind: 'calendar', session: x.sel, date: x.date };
  return { kind: 'custom', date: x.date };
}

/** One-line description of where the date comes from. */
export function sourceWords(p: ExamProfile): string {
  if (p.kind === 'calendar') return 'Follows the official calendar: if the date changes, your plan moves with it.';
  if (p.kind === 'custom') return 'Your own date: it stays exactly as you set it.';
  return isInterviewExam(p.exam) ? 'No target date: Kairos plans steady daily practice.' : 'No date set.';
}

function ChangeSitting({ profile, today, onClose }: { profile: ExamProfile; today: string; onClose(): void }) {
  const { state, commit } = useActiveExam(today);
  const [v, setV] = useState<ExamDraft>(draftOf(profile));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  const error = examErrors({ ...emptyDraft(), picks: [v] }, today)[v.exam];
  const save = async () => {
    setBusy(true);
    try {
      await commit(updateProfile(state, profile.exam, patchFromDraft(v)));
      onClose();
    } catch {
      setErr('We could not save that. Try again.');
      setBusy(false);
    }
  };
  return (
    <Modal title={`${examLabel(profile.exam)}: date and sitting`} onClose={onClose}>
      <SittingBlock value={v} onChange={setV} today={today} error={error} />
      {err && <Banner tone="bad" role="alert" icon={<AlertIcon className="shrink-0" />}>{err}</Banner>}
      <div className="row justify-between gap-s3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={busy} disabled={!!error} onClick={() => void save()}>Save</Button>
      </div>
    </Modal>
  );
}

function ConfirmRemove({ profile, onClose }: { profile: ExamProfile; onClose(): void }) {
  const { state, commit } = useActiveExam();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await commit(removeProfile(state, profile.exam));
      onClose();
    } catch {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Remove ${examLabel(profile.exam)}?`} onClose={onClose}>
      <p className="text-slate">Its plan and date are removed from your list. Your practice history and what you have learned stay, and you can add it again any time.</p>
      <div className="row justify-between gap-s3">
        <Button variant="secondary" onClick={onClose}>Keep it</Button>
        <Button variant="danger" loading={busy} onClick={() => void go()}>Remove {examLabel(profile.exam)}</Button>
      </div>
    </Modal>
  );
}

function statusChip(p: ExamProfile, today: string) {
  const n = profileDaysLeft(p, today);
  if (n === null) return <Chip>No date</Chip>;
  return <Chip tone={n < 0 ? 'neutral' : 'primary'}>{daysWords(p, today)}</Chip>;
}

const SOURCE_SHORT: Record<ExamProfile['kind'], string> = { calendar: 'Official calendar', custom: 'Your own date', none: 'Steady daily practice' };
const dateWords = (p: ExamProfile): string => (p.date && p.kind !== 'none' ? prettyDate(p.date, true) : 'No date yet');

/** The big "43 days to go" of the active exam; plain words when there is no number to show. */
function DaysCount({ profile, today }: { profile: ExamProfile; today: string }) {
  const n = profileDaysLeft(profile, today);
  if (n === null) return null;
  if (n <= 0) return <Chip>{daysWords(profile, today)}</Chip>;
  return <p className="exam-count tabular"><strong>{n}</strong> {n === 1 ? 'day' : 'days'} to go</p>;
}

/** `/exams`: the active exam as the filled panel, the others as rows (soonest first) with Make active / Change date / Remove, and Add an exam. */
export function ManageExamsPage({ today: todayProp }: { today?: string } = {}) {
  const today = todayProp ?? planDate(new Date());
  const { calendar } = useExamCalendar();
  const { loading, state, profiles, setActive } = useActiveExam(today);
  const heroTitle = useRef<HTMLHeadingElement>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [rm, setRm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (loading) return <PageSkeleton cards={3} cols={1} />;
  const sorted = sortProfiles(state, today);
  const current = sorted.find((p) => p.exam === state.active);
  const others = sorted.filter((p) => p !== current);
  const windowOnly = (p: ExamProfile) => p.kind === 'calendar' && !p.date && entriesFor(p.exam, calendar).some((e) => e.session === p.session && e.window);
  const editing = profiles.find((p) => p.exam === edit);
  const removing = profiles.find((p) => p.exam === rm);
  const activate = async (exam: string) => {
    setBusy(exam);
    // the pressed row moves up into the panel: take keyboard focus there with it
    try { await setActive(exam); heroTitle.current?.focus(); } finally { setBusy(null); }
  };
  return (
    <Page>
      <PageHeader
        title="Your exams"
        subtitle="Prepare for several exams at once. One is active: Home, practice and your plan follow it."
        actions={canAddProfile(state) ? <LinkButton to="/exams/add">Add an exam</LinkButton> : undefined}
      />
      {profiles.length === 0 ? (
        <EmptyState title="No exams yet" action={<LinkButton to="/onboarding">Set up your exams</LinkButton>}>Choose the exams you are preparing for and Kairos plans your days.</EmptyState>
      ) : (
        <>
          {current && (
            <Card
              tone="primary"
              as="article"
              className="exam-hero"
              aria-label={examLabel(current.exam)}
              footer={
                <div className="row gap-tight">
                  <Button size="sm" variant="secondary" onClick={() => setEdit(current.exam)}>Change date or sitting</Button>
                  <Button size="sm" variant="danger-ghost" disabled={profiles.length <= 1} onClick={() => setRm(current.exam)} title={profiles.length <= 1 ? 'You need at least one exam' : undefined}>Remove</Button>
                </div>
              }
            >
              <div className="row-between">
                <div className="stack-text min-w-0">
                  <div className="row gap-tight">
                    <h2 ref={heroTitle} tabIndex={-1} className="text-h2">{examLabel(current.exam)}</h2>
                    <Chip tone="primary" icon={<CheckIcon width={16} height={16} />}>Active</Chip>
                  </div>
                  <p className="text-small text-slate">{EXAM_LONG_NAMES[current.exam] ?? current.exam}</p>
                </div>
                <DaysCount profile={current} today={today} />
              </div>
              <div className="stack-text">
                <p className="row gap-tight tabular">{dateWords(current)}{windowOnly(current) && <Chip tone="accent">Exam window</Chip>}</p>
                <p className="text-small text-slate">{sourceWords(current)}</p>
              </div>
            </Card>
          )}
          {others.length > 0 && (
            <Section title="Other exams" aside={<span className="text-small text-slate tabular">{profiles.length} of {MAX_PROFILES} exams used</span>}>
              <div className="exam-list">
                {others.map((p) => (
                  <article key={p.exam} className="exam-row" aria-label={examLabel(p.exam)}>
                    <div className="exam-row-name">
                      <h3>{examLabel(p.exam)}</h3>
                      <p className="text-small text-slate">{EXAM_LONG_NAMES[p.exam] ?? p.exam}</p>
                    </div>
                    <div className="exam-row-date">
                      <p className="tabular">{dateWords(p)}</p>
                      <p className="text-small text-slate">{SOURCE_SHORT[p.kind]}</p>
                    </div>
                    <div className="exam-row-days">{windowOnly(p) ? <Chip tone="accent">Exam window</Chip> : statusChip(p, today)}</div>
                    <div className="exam-row-act">
                      <Button size="sm" variant="secondary" loading={busy === p.exam} disabled={busy !== null} onClick={() => void activate(p.exam)}>Make active</Button>
                      <IconButton variant="ghost" className="btn-quiet" label="Change date or sitting" title="Change date or sitting" onClick={() => setEdit(p.exam)}><CalendarIcon width={20} height={20} /></IconButton>
                      <IconButton variant="ghost" className="btn-quiet" label="Remove" title="Remove" onClick={() => setRm(p.exam)}><TrashIcon width={20} height={20} /></IconButton>
                    </div>
                  </article>
                ))}
              </div>
            </Section>
          )}
          <p className="text-small text-slate">You can track up to {MAX_PROFILES} exams. Your mastery is shared: practising a topic helps every exam that has it.</p>
        </>
      )}
      {editing && <ChangeSitting profile={editing} today={today} onClose={() => setEdit(null)} />}
      {removing && <ConfirmRemove profile={removing} onClose={() => setRm(null)} />}
    </Page>
  );
}
