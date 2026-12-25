import { Link } from 'react-router';
import { ContentHtml } from '../components/QuestionView';
import { Card } from '../components/ui';
import { findPage, loadIndex, loadNotes, useLoaded, type NotesPage } from './data';
import { notesLink } from './links';

/** Short recap of the topic being practised (the idea and its key points), closed by default once questions are on screen. Shows nothing if there are no notes. */
export function TopicCard({ chapter, topic }: { chapter: string; topic: string }) {
  const { data } = useLoaded(async () => {
    const hit = findPage(await loadIndex(), chapter);
    if (!hit) return null;
    const page = await loadNotes<NotesPage>(hit.page.id);
    return page.sections.find((s) => s.topic === topic) ?? null;
  }, `${chapter}|${topic}`);
  if (!data?.gist) return null;
  return (
    <Card tone="primary">
      <details>
        <summary className="text-body font-semibold">{data.h}: quick recap</summary>
        <div className="stack-label mt-s3">
          <ContentHtml markdown={data.gist} />
          <ul className="bullets stack-text">{data.keys?.map((k) => <li key={k}><ContentHtml as="span" markdown={k} /></li>)}</ul>
          <Link className="text-link text-small" to={notesLink(chapter)}>Read the full notes</Link>
        </div>
      </details>
    </Card>
  );
}
