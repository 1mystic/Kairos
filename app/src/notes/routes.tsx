import type { RouteObject } from 'react-router';
import { NotesHub } from './NotesHub';
import { NotesPageScreen } from './NotesPageScreen';

export const notesRoutes: RouteObject[] = [
  { path: '/notes', element: <NotesHub /> },
  { path: '/notes/:page', element: <NotesPageScreen /> },
];
