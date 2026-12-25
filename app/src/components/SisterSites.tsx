import { ArrowRightIcon } from './icons';
import { Card, CardGrid, Section } from './ui';

/** Our other study sites. Plain outbound links in a new tab: nothing about the student is passed along. */
export const SISTER_SITES = {
  interview: { name: 'Interview Room', url: 'https://devml-library.pages.dev/sites/interview-room/', about: 'Prepare for technical interviews.' },
  diction: { name: 'Diction', url: 'https://devml-library.pages.dev/sites/diction/', about: 'Build professional vocabulary and speaking skills.' },
} as const;
export type SisterSite = keyof typeof SISTER_SITES;

export function SisterSites({ title, sites }: { title: string; sites: readonly SisterSite[] }) {
  return (
    <Section title={title}>
      <CardGrid cols={sites.length > 1 ? 2 : 1}>
        {sites.map((id) => {
          const s = SISTER_SITES[id];
          return (
            <Card key={id} as="article">
              <div className="row-between">
                <div className="stack-text min-w-0 flex-1 basis-48">
                  <h3 className="text-h3">{s.name}</h3>
                  <p className="text-small text-slate">{s.about}</p>
                </div>
                <a className="btn btn-secondary" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.name} (new tab)`}>Open <ArrowRightIcon /></a>
              </div>
            </Card>
          );
        })}
      </CardGrid>
    </Section>
  );
}
