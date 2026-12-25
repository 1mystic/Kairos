import type { RouteObject } from 'react-router';
import { AddExamPage } from './AddExam';
import { ManageExamsPage } from './ManageExams';

/** Mount inside the AppLayout route in App.tsx; the same paths are listed in shell/lazyRoutes.tsx. */
export const examRoutes: RouteObject[] = [
  { path: '/exams', element: <ManageExamsPage /> },
  { path: '/exams/add', element: <AddExamPage /> },
];
