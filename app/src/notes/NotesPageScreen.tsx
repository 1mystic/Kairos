import { useEffect, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router';
import { BookmarkIcon, CheckIcon, PrintIcon } from '../components/icons';
import { ContentHtml } from '../components/QuestionView';
import { Button, Columns, EmptyState, LinkButton, Page, PageHeader, PageSkeleton, Section } from '../components/ui';
import { useDocumentTitle } from '../shell/useDocumentTitle';
import { findPage, loadIndex, loadNotes, useLoaded, type NotesIndex, type NotesPage, type NotesSection } from './data';
import { Figure } from './Figure';
import { notesLink, practiceTopicLink } from './links';
import { useMarks } from './marks';
import './notes.css';

const LEVELS = ['Intuition', 'Definitions', 'Mechanics', 'Analysis', 'Deep dive'];
const Md = ({ t, className }: { t: string; className?: string }) => <ContentHtml as="span" markdown={t} {...(className ? { className } : {})} />;

/** `/notes/:page` (page id or chapter id). */
export function NotesPageScreen() {
  const { page: ref = '' } = useParams();
  const { data, error, retry } = useLoaded(async () => {
    const index = await loadIndex();
    const hit = findPage(index, ref);
    return { index, page: hit ? await loadNotes<NotesPage>(hit.page.id) : null };
  }, ref);
  const back = <LinkButton to="/notes" variant="secondary">All notes</LinkButton>;
  if (error) return <Page width="reading"><EmptyState title="Could not load this page" action={<><Button onClick={retry}>Try again</Button> {back}</>}>Check your connection, then try again.</EmptyState></Page>;
  if (!data) return <PageSkeleton width="reading" cards={3} cols={1} />;
  if (!data.page) return <Page width="reading"><EmptyState title="No such notes page" action={back}>It may have been renamed.</EmptyState></Page>;
  return <NotesPageView key={data.page.id} index={data.index} page={data.page} />;
}

export function NotesPageView({ index, page }: { index: NotesIndex; page: NotesPage }) {
  useDocumentTitle(page.title);
  const { hash } = useLocation();
  const read = useMarks('read');
  const saved = useMarks('saved');
  const nav = findPage(index, page.id);
  useEffect(() => {
    if (!hash) return;
    // after the content is laid out (the app scrolls to the top on navigation)
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView?.(), 60);
    return () => clearTimeout(t);
  }, [hash]);

  const toc = [
    ...page.sections.map((s, i) => ({ id: `s${i + 1}`, label: s.h })),
    ...(page.tables.length ? [{ id: 'tables', label: 'Tables' }] : []),
    ...(page.sheet.length ? [{ id: 'sheet', label: 'Revision sheet' }] : []),
  ];
  const tocList = <ul className="nt-toc">{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.label}</a></li>)}</ul>;

  return (
    <Page width="app">
      <PageHeader title={page.title} subtitle={<Md t={page.point} />} />
      <div className="row-actions nt-tools">
        {page.chapter && <LinkButton to={practiceTopicLink(page.exam, page.chapter)}>Quiz me on 15</LinkButton>}
        <Button variant="secondary" aria-pressed={saved.has(page.id)} onClick={() => saved.toggle(page.id)}><BookmarkIcon width={18} height={18} />{saved.has(page.id) ? 'Saved' : 'Save'}</Button>
        <Button variant="secondary" onClick={() => window.print()}><PrintIcon width={18} height={18} />Print</Button>
      </div>
      {page.meta.length > 0 && <dl className="nt-meta">{page.meta.map(([k, v]) => <div key={k}><dt className="text-small text-slate">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>}
      <details className="card nt-toc-small lg:hidden"><summary className="font-semibold">On this page</summary>{tocList}</details>
      <Columns ratio="main-side" sideFrom="lg" side={<nav aria-label="On this page" className="stack-label"><span className="text-small text-slate">On this page</span>{tocList}</nav>}>
        <div className="nt-body">
          {page.figure && <Figure svg={page.figure.svg} label={page.figure.label} cap={page.figure.cap} caption={<Md t={page.figure.cap} />} />}
          {page.sections.map((s, i) => <Topic key={s.h} s={s} id={`s${i + 1}`} page={page} />)}
          {page.tables.length > 0 && (
            <section id="tables" className="nt-sec">
              <h2>Tables</h2>
              {page.tables.map((t) => (
                <div key={t.h} className="stack-label">
                  <h3>{t.h}</h3>
                  <div className="nt-table" tabIndex={0} role="group" aria-label={t.h}>
                    <table><thead><tr>{t.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                      <tbody>{t.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}><Md t={c} /></td>)}</tr>)}</tbody></table>
                  </div>
                </div>
              ))}
            </section>
          )}
          {page.sheet.length > 0 && <section id="sheet" className="nt-sheet"><h2>Revision sheet</h2><Bullets items={page.sheet} /></section>}
          {page.sources.length > 0 && (
            <Section title="Sources"><ul className="bullets stack-text text-small">{page.sources.map(([n, u]) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{n}</a></li>)}</ul></Section>
          )}
          <p className="text-small text-slate">These notes were written with care but not checked line by line against official sources. Confirm dates, rules and current affairs on the official site.</p>
          <div className="row-between nt-tools">
            <Button variant={read.has(page.id) ? 'secondary' : 'primary'} aria-pressed={read.has(page.id)} onClick={() => read.toggle(page.id)}>{read.has(page.id) ? <><CheckIcon width={18} height={18} />Read</> : 'Mark as read'}</Button>
            <span className="row-actions">
              {nav?.prev && <LinkButton variant="ghost" to={notesLink(nav.prev.id)}>Previous: {nav.prev.title}</LinkButton>}
              {nav?.next && <LinkButton variant="ghost" to={notesLink(nav.next.id)}>Next: {nav.next.title}</LinkButton>}
            </span>
          </div>
        </div>
      </Columns>
    </Page>
  );
}

const Bullets = ({ items }: { items: readonly string[] }): ReactNode => <ul className="bullets nt-bullets">{items.map((b) => <li key={b}><Md t={b} /></li>)}</ul>;

function Topic({ s, id, page }: { s: NotesSection; id: string; page: NotesPage }) {
  return (
    <section id={id} className="nt-sec">
      <h2>{s.h}</h2>
      {s.gist && <p className="nt-gist"><Md t={s.gist} /></p>}
      {s.levels?.map((l, i) => (
        <div key={i} className="nt-level">
          <span className="nt-level-name text-small">{LEVELS[i] ?? `Level ${i + 1}`}</span>
          <ContentHtml markdown={l} />
        </div>
      ))}
      <div className="nt-key">{s.levels && <h3>Key points</h3>}<Bullets items={s.b} /></div>
      {s.trap?.map((t) => <p key={t} className="nt-trap"><strong>Watch out</strong><Md t={t} /></p>)}
      {s.topic && page.chapter && <div className="nt-tools"><LinkButton size="sm" variant="secondary" to={practiceTopicLink(page.exam, page.chapter, s.topic, 10)}>Practise this topic</LinkButton></div>}
    </section>
  );
}
