import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckIcon } from '../components/icons';
import { ContentHtml } from '../components/QuestionView';
import { SisterSites } from '../components/SisterSites';
import { Button, Card, CardGrid, Chip, EmptyState, Input, LinkButton, Page, PageHeader, PageSkeleton, ProgressBar, Section, Tabs } from '../components/ui';
import { useActiveExam } from '../exams/useActiveExam';
import { examLabel } from '../plan/syllabus';
import { useDocumentTitle } from '../shell/useDocumentTitle';
import { excerpt, findPage, loadIndex, loadNotes, searchNotes, useLoaded, type NotesIndex, type NotesPageRef, type SearchRow } from './data';
import { notesLink, practiceTopicLink } from './links';
import { useMarks } from './marks';
import './notes.css';

const SAVED = 'saved';

/** `/notes`: one tab per track, search over every page, read ticks and saved pages. */
export function NotesHub() {
  useDocumentTitle('Notes');
  const { data, error, retry } = useLoaded(loadIndex, 'index');
  if (error) return <Page width="reading"><EmptyState title="Could not load the notes" action={<Button onClick={retry}>Try again</Button>}>Check your connection. Pages you have already opened still work offline.</EmptyState></Page>;
  if (!data) return <PageSkeleton cards={6} />;
  return <NotesHubView index={data} />;
}

export function NotesHubView({ index }: { index: NotesIndex }) {
  const { active } = useActiveExam();
  const [sp, setSp] = useSearchParams();
  const read = useMarks('read');
  const saved = useMarks('saved');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const search = useLoaded(async () => (q.length >= 2 ? loadNotes<SearchRow[]>('search') : null), q.length >= 2 ? 'on' : 'off');
  const hits = useMemo(() => (search.data ? searchNotes(search.data, q) : []), [search.data, q]);

  const want = sp.get('exam') ?? active?.exam;
  const tab = want === SAVED || index.tracks.some((t) => t.exam === want) ? want! : index.tracks[0]!.exam;
  const track = index.tracks.find((t) => t.exam === tab);
  const pages = track ? track.pages : index.tracks.flatMap((t) => t.pages.filter((p) => saved.has(p.id)));
  const nRead = pages.filter((p) => read.has(p.id)).length;

  return (
    <Page width="app">
      <PageHeader title="Notes" subtitle="Short study notes with worked levels, common mistakes, tables and a revision sheet for every topic." />
      <Input type="search" aria-label="Search all notes" placeholder="Search all notes" value={query} onChange={(e) => setQuery(e.target.value)} />
      {q.length >= 2 ? (
        <Section title="Results" aside={search.data ? <span className="text-small text-slate tabular">{hits.length === 40 ? 'Top 40' : hits.length}</span> : undefined}>
          {search.error ? <EmptyState title="Search is not available" action={<Button onClick={search.retry}>Try again</Button>}>Check your connection.</EmptyState>
            : !search.data ? <p className="text-slate" role="status">Searching…</p>
            : hits.length === 0 ? <EmptyState title="Nothing found">Try fewer or different words.</EmptyState>
            : (
              <ul className="nt-list">
                {hits.map(({ row: [id, sec, h, text] }) => {
                  const f = findPage(index, id);
                  return f && (
                    <li key={`${id}:${sec}`}>
                      <Link to={`${notesLink(id)}#${sec < 0 ? 'sheet' : `s${sec + 1}`}`} className="nt-hit">
                        <span className="font-semibold">{h}</span>
                        <span className="text-small text-slate">{f.page.title} · {f.track.title}</span>
                        <span className="text-small text-slate">{excerpt(text, q)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
        </Section>
      ) : (
        <>
          <Tabs label="Track" value={tab} onChange={(id) => setSp(id === index.tracks[0]!.exam ? {} : { exam: id }, { replace: true })}
            tabs={[...index.tracks.map((t) => ({ id: t.exam, label: examLabel(t.exam) })), { id: SAVED, label: `Saved ${saved.size}` }]} />
          {track && (
            <Card tone="primary">
              <div className="row-between">
                <div className="stack-text min-w-0 flex-1 basis-48">
                  <span className="text-h3">{track.title}</span>
                  <ContentHtml markdown={track.point} className="text-small text-slate" />
                </div>
                <LinkButton to={`/practice?exam=${track.exam}`}>Practise {examLabel(track.exam)}</LinkButton>
              </div>
              <ProgressBar value={nRead} max={pages.length} label="Pages read" />
              <span className="text-small text-slate tabular">{nRead} of {pages.length} pages read</span>
            </Card>
          )}
          {pages.length === 0 ? <EmptyState title="No saved pages yet">Open a page and choose Save to keep it here.</EmptyState> : (
            <CardGrid as="ul" cols="auto" gap="tight">
              {pages.map((p) => <PageCard key={p.id} p={p} exam={index.tracks.find((t) => t.pages.includes(p))!.exam} read={read.has(p.id)} onRead={() => read.toggle(p.id)} />)}
            </CardGrid>
          )}
          <SisterSites title="Beyond the exam" sites={['interview', 'diction']} />
        </>
      )}
    </Page>
  );
}

function PageCard({ p, exam, read, onRead }: { p: NotesPageRef; exam: string; read: boolean; onRead(): void }) {
  return (
    <li className="card">
      <Link to={notesLink(p.id)} className="stack-text text-ink no-underline">
        <span className="text-body font-semibold">{p.title}</span>
        {p.note && <span className="text-small text-slate">{p.note}</span>}
        <span className="text-small text-slate tabular">{p.secs.length} topics{p.n ? ` · ${p.n} questions` : ''}</span>
      </Link>
      <div className="row-between card-footer">
        {p.chapter ? <Link to={practiceTopicLink(exam, p.chapter)} className="text-link text-small">Quiz me on 15</Link> : <Chip>Overview</Chip>}
        <Button size="sm" variant="ghost" aria-pressed={read} onClick={onRead} aria-label={`${read ? 'Mark as not read' : 'Mark as read'}: ${p.title}`}>{read ? <><CheckIcon width={16} height={16} />Read</> : 'Mark read'}</Button>
      </div>
    </li>
  );
}
