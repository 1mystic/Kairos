import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import type { Question } from '@kairos/core';
import { useManifest } from '../bank/hooks';
import { Banner, Button, EmptyState, LinkButton, Page, PageSkeleton } from '../components/ui';
import { useSignInNudge, useStore } from '../store';
import { userBankSource } from '../store/bank';
import { BankContext } from '../store/bankHooks';
import { getSessionBuffer, isResumable, type BufferedSession } from './buffer';
import { commitSession } from './finish';
import { reportSession } from '../telemetry';
import { buildQueue, RECENCY_DAYS, seenIds, thetaFor, type Band } from './queue';
import { SessionRunner } from './SessionRunner';
import { TopicCard } from '../notes/TopicCard';
import { bankShardSource, mergeSources, type QuestionSource } from './sources';

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; retry?: () => void }
  | { kind: 'empty' }
  | { kind: 'resume'; saved: BufferedSession; pool: Question[] }
  | { kind: 'run'; questions: Question[]; base: RunBase; initial: BufferedSession | null; repeats: number }
  | { kind: 'saving' };
type RunBase = Parameters<typeof SessionRunner>[0]['base'];

const DAY = 86_400_000;
const newId = () => `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function SessionScreen() {
  const { exam = '', chapter = '' } = useParams();
  const [sp] = useSearchParams();
  const store = useStore();
  const { nudge } = useSignInNudge();
  const navigate = useNavigate();
  const manifest = useManifest();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const buffer = getSessionBuffer();
  const started = useRef<string | null>(null);

  const chapters = chapter === 'mixed' ? (sp.get('chapters') ?? '').split(',').filter(Boolean) : [chapter];
  const size = Number(sp.get('size')) || 10;
  const mode = sp.get('mode') === 'timed' ? 'timed' : 'relaxed';
  const bands = new Set((sp.get('bands') ?? '').split(',').filter((b): b is Band => b === 'E' || b === 'M' || b === 'H'));
  const unseen = sp.get('unseen') === '1';
  const chapterKey = chapters.join(',');
  const myParam = sp.get('my');
  const my: 'only' | '1' | undefined = myParam === 'only' ? 'only' : myParam === '1' ? '1' : undefined;
  const selfCheck = sp.get('selfcheck') === '1';
  const bank = useContext(BankContext)?.store ?? null;
  const list = (k: string) => (sp.get(k) ?? '').split(',').filter(Boolean);
  const topicsKey = sp.get('topic') ?? '';
  const typesKey = sp.get('types') ?? '';
  /** an exact list of questions (review, retry mistakes): asked as given, seen or not */
  const idsKey = sp.get('ids') ?? '';
  const mineKey = `${my ?? ''}${selfCheck ? 's' : ''}|${topicsKey}|${typesKey}|${idsKey}`;

  const mineMeta = { ...(my ? { my } : {}), ...(my && selfCheck ? { selfCheck } : {}) };

  const start = useCallback(
    async (pool: Question[]) => {
      const now = Date.now();
      if (idsKey) {
        const byId = new Map(pool.map((x) => [x.id, x]));
        const picked = list('ids').map((id) => byId.get(id)).filter((x): x is Question => !!x);
        if (picked.length === 0) return setPhase({ kind: 'empty' });
        const base: RunBase = { id: newId(), startedAt: now, exam, chapter, chapters, mode, size: picked.length, seed: 0, ...mineMeta };
        return setPhase({ kind: 'run', questions: picked, base, initial: null, repeats: 0 });
      }
      // bounded reads: the cloud store bills one read per session doc
      const sessions = await store.listSessions(unseen ? { limit: 300 } : { since: now - RECENCY_DAYS * DAY, limit: 200 }).catch(() => []);
      const mastery = (await store.getState('mastery').catch(() => null)) as Record<string, { θ: number; n: number }> | null;
      const seed = Math.floor(Math.random() * 2 ** 32);
      const q = buildQueue(pool, { size, seed, seen: seenIds(sessions), theta: thetaFor(pool, mastery), bands, selfCheck, types: new Set(list('types')), topics: new Set(list('topic')) });
      if (q.questions.length === 0) return setPhase({ kind: 'empty' });
      const base: RunBase = { id: newId(), startedAt: now, exam, chapter, chapters, mode, size, seed, ...mineMeta };
      setPhase({ kind: 'run', questions: q.questions, base, initial: null, repeats: q.repeats });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, exam, chapterKey, size, mode, unseen, sp.get('bands'), mineKey],
  );

  useEffect(() => {
    if (!manifest.data) return;
    // one load per (exam, chapters, own-questions) combination; a route change inside this mounted screen starts over
    const runKey = `${exam}/${chapterKey}/${mineKey}`;
    if (started.current === runKey) return;
    if (started.current !== null) setPhase({ kind: 'loading' });
    started.current = runKey;
    const files = manifest.data.manifest.files;
    const refs =
      my === 'only'
        ? []
        : chapters
            .map((c) => files.find((f) => f.kind === 'shard' && f.exam === exam && f.chapter === c))
            .filter((f): f is NonNullable<typeof f> => !!f && !!f.subject && !!f.chapter);
    const sources: QuestionSource[] = refs.map((f) => bankShardSource({ exam, subject: f.subject!, chapter: f.chapter! }));
    if (my && bank) {
      const own = (chapter?: string) => userBankSource(bank, { includeSelfCheck: selfCheck, exam, chapter });
      // mixed/own: one source per chapter, or every chapter when none are named
      if (chapters.length > 0 && chapter === 'mixed') sources.push(...chapters.map((c) => own(c)));
      else if (chapter !== 'mixed') sources.push(own(chapter));
      else sources.push(own());
    }
    if (sources.length === 0) return setPhase({ kind: 'empty' });
    const source = mergeSources(`practice:${exam}/${chapterKey}${my ? `/my-${my}` : ''}`, chapterKey, sources);
    (async () => {
      try {
        const pool = await source.load();
        const saved = await buffer.load().catch(() => null);
        // a filtered or exact-list session starts what was asked for; resume is offered on the chapter itself
        if (!idsKey && !topicsKey && !typesKey && isResumable(saved, Date.now()) && saved.exam === exam && saved.chapters.join(',') === chapterKey && (saved.my ?? '') === (my ?? ''))
          return setPhase({ kind: 'resume', saved, pool });
        await start(pool);
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, [manifest.data, exam, chapterKey, buffer, start, bank, mineKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const resume = (saved: BufferedSession, pool: Question[]) => {
    const byId = new Map(pool.map((q) => [q.id, q]));
    const questions = saved.qids.map((id) => byId.get(id)).filter((q): q is Question => !!q);
    if (questions.length !== saved.qids.length) return void discardAndStart(pool);
    const base: RunBase = { id: saved.id, startedAt: saved.startedAt, exam: saved.exam, chapter: saved.chapter, chapters: saved.chapters, mode: saved.mode, size: saved.size, seed: saved.seed, ...(saved.my ? { my: saved.my } : {}), ...(saved.selfCheck ? { selfCheck: true } : {}) };
    setPhase({ kind: 'run', questions, base, initial: saved, repeats: 0 });
  };
  const discardAndStart = async (pool: Question[]) => {
    await buffer.clear().catch(() => {});
    setPhase({ kind: 'loading' });
    await start(pool);
  };

  const finish = async (
    run: { questions: Question[]; base: RunBase },
    r: { events: Parameters<typeof commitSession>[2]['events']; reasons: Record<string, string>; endedAt: number },
  ) => {
    setPhase({ kind: 'saving' });
    const { base } = run;
    try {
      const committed = await commitSession(
        store,
        {
          id: base.id,
          startedAt: base.startedAt,
          endedAt: r.endedAt,
          exam: base.exam,
          chapter: base.chapter,
          chapters: base.chapters,
          mode: base.mode,
          ...(base.my ? { my: base.my } : {}),
          ...(base.selfCheck ? { selfCheck: true } : {}),
        },
        { events: r.events, questions: run.questions, reasons: r.reasons },
      );
      try { const sm = committed.result.summary; reportSession({ exam: base.exam, answered: sm.correct + sm.wrong, correct: sm.correct }); } catch { /* telemetry never blocks */ }
      await buffer.clear().catch(() => {});
      nudge('first_session');
      navigate(`/practice/summary/${base.id}`, { replace: true });
    } catch (e) {
      // the buffer is kept, so nothing is lost; the student can retry
      setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e), retry: () => void finish(run, r) });
    }
  };

  const back = (
    <LinkButton to="/practice" variant="secondary">
      Back to chapters
    </LinkButton>
  );

  if (manifest.error) return <Page width="reading"><EmptyState title="Could not load questions" action={back}>Check your connection and try again.</EmptyState></Page>;
  switch (phase.kind) {
    case 'loading':
      return <PageSkeleton width="reading" cards={2} cols={1} />;
    case 'saving':
      return (
        <Page width="reading">
          <EmptyState title="Saving your session">Just a moment.</EmptyState>
        </Page>
      );
    case 'error':
      return (
        <Page width="reading">
          <EmptyState
            title={phase.retry ? 'We could not save your session yet' : 'Something went wrong'}
            action={<>{phase.retry && <Button onClick={phase.retry}>Try again</Button>} {back}</>}
          >
            {phase.retry ? 'Your answers are safe on this device. Check your connection and try again.' : phase.message}
          </EmptyState>
        </Page>
      );
    case 'empty':
      return <Page width="reading"><EmptyState title="No questions to practise here" action={back}>This chapter has no questions yet, or none match your filters.</EmptyState></Page>;
    case 'resume':
      return (
        <Page width="reading">
          <Banner
            actions={
              <>
                <Button onClick={() => resume(phase.saved, phase.pool)}>Resume session</Button>
                <Button variant="secondary" onClick={() => void discardAndStart(phase.pool)}>Start fresh</Button>
              </>
            }
          >
            You have an unfinished session ({phase.saved.index} of {phase.saved.qids.length} done).
          </Banner>
        </Page>
      );
    case 'run':
      return (
        <Page width="app">
          {phase.repeats > 0 && (
            <Banner>Only a few new questions are left here, so {phase.repeats} repeat from the last three weeks.</Banner>
          )}
          {topicsKey && <TopicCard chapter={chapter} topic={topicsKey} />}
          <SessionRunner
            key={phase.base.id}
            questions={phase.questions}
            base={phase.base}
            initial={phase.initial}
            buffer={buffer}
            onFinish={(r) => void finish(phase, r)}
            onLeave={() => navigate('/practice')}
          />
        </Page>
      );
  }
}
