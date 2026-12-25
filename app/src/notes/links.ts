/** Exams whose study notes ship with the app (content/sources/promptuarium). Small on purpose: imported by the practice screens. */
export const NOTES_EXAMS: ReadonlySet<string> = new Set(['BHEL_IT', 'MPPSC_PRE', 'MPPSC_MAINS', 'STATS', 'MATH_CORE', 'QUANT', 'SQL']);

/** Notes of a chapter: `/notes/:page` accepts a page id or a chapter id. */
export const notesLink = (chapterOrPage: string): string => `/notes/${chapterOrPage}`;

export const practiceTopicLink = (exam: string, chapter: string, topic?: string, size = 15): string =>
  `/practice/${exam}/${chapter}?size=${size}&mode=relaxed${topic ? `&topic=${topic}` : ''}`;
