/**
 * /admin (GitHub issue #153): the admin area, for accounts with the admin role. Admins sign in
 * on the website like any player; there is no separate login. Loaded on demand (routes.tsx):
 * its charts stay out of the main bundle.
 *
 * GET /admin/session decides what shows:
 *   - 200 → the tabs (Overview, Logs, Bot games, Users) and the screen for the address;
 *   - 403 NOT_AN_ADMIN → "This account isn't an admin" (no sign-out forced);
 *   - 401 ADMIN_LOGIN_REQUIRED → like any 401, the login screen, then back here (useReturnTo).
 * An admin call refused later with 403 asks again (useAdminAccessCheck), so the page follows.
 */
import { Link, NavLink, Route, Routes } from 'react-router';
import { isNotAnAdmin, useAdminSession } from '../../entities/admin/index.ts';
import { toUserMessage } from '../../shared/lib/errors.ts';
import { useDocumentTitle } from '../../shared/lib/useDocumentTitle.ts';
import { Alert, Button, buttonClassName, PageHeader, Spinner } from '../../shared/ui/index.ts';
import { BotGamesPage } from './bots/BotGamesPage.tsx';
import { LogsPage } from './server-logs/LogsPage.tsx';
import { OverviewPage } from './overview/OverviewPage.tsx';
import { UsersPage } from './users/UsersPage.tsx';

const TABS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/logs', label: 'Logs', end: false },
  { to: '/admin/bots', label: 'Bot games', end: false },
  { to: '/admin/users', label: 'Users', end: false },
] as const;

export default function AdminArea() {
  useDocumentTitle('Admin · QuickChess');
  const session = useAdminSession();

  if (session.isPending) return <Spinner label="Checking your account…" />;
  if (session.isError) {
    if (isNotAnAdmin(session.error)) return <NotAnAdmin />;
    return (
      <Alert tone="error">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Couldn't open the admin area: {toUserMessage(session.error)}</span>
          <Button size="sm" onClick={() => void session.refetch()}>
            Try again
          </Button>
        </div>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Admin" className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={buttonClassName({ variant: 'option', size: 'sm' })}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<OverviewPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="bots" element={<BotGamesPage />} />
        <Route path="users" element={<UsersPage me={session.data.username} />} />
        <Route path="*" element={<PageHeader title="Page not found" />} />
      </Routes>
    </div>
  );
}

function NotAnAdmin() {
  return (
    <section className="space-y-4">
      <PageHeader title="Admin" />
      <Alert tone="warning">This account isn't an admin.</Alert>
      <Link to="/lobby" className={buttonClassName({ size: 'sm' })}>
        Back to the lobby
      </Link>
    </section>
  );
}
