import { lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter, createHashRouter, Navigate } from 'react-router';
import { AppShell } from './components/app-shell';
import { RouteError } from './components/route-error';
import { LoginPage, SignupPage } from './features/auth/auth-pages';
import { RequireSession } from './features/auth/require-session';
import { InboxPage } from './features/conversations/inbox-page';

/** Les écrans secondaires se chargent à la demande, l'accueil reste immédiat. */
function page<T>(load: () => Promise<T>, name: keyof T) {
  const Component = lazy(async () => ({ default: (await load())[name] as ComponentType }));
  return (
    <Suspense fallback={null}>
      <Component />
    </Suspense>
  );
}

/** L'aperçu est servi comme une page statique : les adresses passent après le #. */
const createRouter = import.meta.env.VITE_DEMO === '1' ? createHashRouter : createBrowserRouter;

export const router = createRouter([
  { path: '/connexion', element: <LoginPage />, errorElement: <RouteError /> },
  { path: '/inscription', element: <SignupPage />, errorElement: <RouteError /> },
  {
    errorElement: <RouteError />,
    element: (
      <RequireSession>
        <AppShell />
      </RequireSession>
    ),
    children: [
      {
        // Un écran qui plante garde le menu autour de lui.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Navigate to="/conversations" replace /> },
          { path: 'conversations/:id?', element: <InboxPage /> },
          { path: 'relances', element: page(() => import('./features/followups/followups-page'), 'FollowUpsPage') },
          { path: 'demander', element: page(() => import('./features/ask/ask-page'), 'AskPage') },
          { path: 'assistant', element: page(() => import('./features/assistant/assistant-page'), 'AssistantPage') },
          { path: 'clients/:id?', element: page(() => import('./features/contacts/clients-page'), 'ClientsPage') },
          { path: 'admin', element: page(() => import('./features/admin/admin-page'), 'AdminPage') },
          { path: 'reglages', element: page(() => import('./features/settings/settings-page'), 'SettingsPage') },
          { path: '*', element: <Navigate to="/conversations" replace /> },
        ],
      },
    ],
  },
]);
