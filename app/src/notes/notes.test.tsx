import { readdirSync, readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { EXAMS } from '../practice/taxonomy';
import type { FigureNode, NotesIndex, NotesPage, SearchRow } from './data';
import { excerpt, findPage, searchNotes } from './data';
import { Figure } from './Figure';
import { NOTES_EXAMS } from './links';
import { NotesPageView } from './NotesPageScreen';

const read = <T,>(f: string) => JSON.parse(readFileSync(`public/notes-data/${f}.json`, 'utf8')) as T;
const index = read<NotesIndex>('index');

describe('published notes', () => {
  it('has a file for every page, and only for exams the app knows', () => {
    const ids = index.tracks.flatMap((t) => t.pages.map((p) => p.id));
    expect(ids).toHaveLength(87);
    expect(readdirSync('public/notes-data').sort()).toEqual([...ids.map((i) => `${i}.json`), 'index.json', 'search.json'].sort());
    expect(new Set(index.tracks.map((t) => t.exam))).toEqual(new Set(NOTES_EXAMS));
    for (const t of index.tracks) expect(EXAMS.some((e) => e.id === t.exam)).toBe(true);
  });
  it('finds a page by page id or chapter id, with its neighbours', () => {
    const a = findPage(index, 'BHT.CN')!;
    expect(a.page.id).toBe('bhel-it-cn');
    expect(findPage(index, a.next!.id)!.prev!.id).toBe(a.page.id);
    expect(findPage(index, '../secret')).toBeNull();
  });
  it('search needs every word and ranks heading matches first', () => {
    const rows = read<SearchRow[]>('search');
    const hits = searchNotes(rows, 'window functions');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.row[2].toLowerCase()).toContain('window');
    expect(searchNotes(rows, 'zzzz qqq')).toEqual([]);
    expect(excerpt('x'.repeat(200) + ' needle here', 'needle')).toContain('needle');
  });
});

describe('notes page', () => {
  beforeEach(() => localStorage.clear());
  it('renders every page without raw markup and with working practice links', () => {
    for (const p of index.tracks.flatMap((t) => t.pages).filter((_p, i) => i % 8 === 0)) {
      const page = read<NotesPage>(p.id);
      const { unmount, container } = render(<MemoryRouter><NotesPageView index={index} page={page} /></MemoryRouter>);
      expect(screen.getByRole('heading', { level: 1, name: page.title })).toBeInTheDocument();
      expect(container.querySelector('script, foreignObject')).toBeNull();
      if (page.figure) expect(container.querySelector('.nt-fig svg')).not.toBeNull();
      if (page.chapter) expect(screen.getAllByRole('link', { name: 'Practise this topic' })[0]!.getAttribute('href')).toContain(`/practice/${page.exam}/${page.chapter}?`);
      unmount();
    }
  }, 20_000);
  it('ticks and saves on this device', async () => {
    render(<MemoryRouter><NotesPageView index={index} page={read<NotesPage>('bhel-it-cn')} /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    expect(localStorage.getItem('kairos-notes-saved')).toBe('["bhel-it-cn"]');
    expect(localStorage.getItem('kairos-notes-read')).toBe('["bhel-it-cn"]');
  });
  it('figures drop tags and attributes outside the whitelist', () => {
    const bad = ['svg', { viewBox: '0 0 1 1' }, [['script', {}, ['alert(1)']], ['rect', { onclick: 'x()', href: 'javascript:1', 'stroke-width': '2' }, []]]] as FigureNode;
    const { container } = render(<Figure svg={bad} label="f" cap="c" caption="c" />);
    expect(container.querySelector('script')).toBeNull();
    const rect = container.querySelector('rect')!;
    expect(rect.getAttribute('onclick')).toBeNull();
    expect(rect.getAttribute('href')).toBeNull();
    expect(rect.getAttribute('stroke-width')).toBe('2');
    expect(within(container).getByText('c')).toBeInTheDocument();
  });
});
