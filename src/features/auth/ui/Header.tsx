/**
 * The bar at the top of every screen: Back (in-app history, or home when opened from a link),
 * the QuickChess link (home = the lobby when logged in, the login screen otherwise), the app
 * version, the main links (Admin only for admins, on the website: #153), the player's name and
 * Log out.
 */
import { Link, useLocation, useNavigate } from 'react-router';
import { AppVersion } from '../../app-shell/index.ts';
import { updater } from '../../app-update/index.ts';
import { GetTheAppLink } from '../../download/index.ts';
import { useAdminSession } from '../../../entities/admin/index.ts';
import { isNativeApp } from '../../../shared/lib/platform.ts';
import { Button } from '../../../shared/ui/index.ts';
import { displayName, useSession } from '../session/session.ts';

export function Header() {
  const { session, logout } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const name = displayName(session);
  // Asked once per sign-in; a player gets 403 NOT_AN_ADMIN and sees no link. The admin area is
  // for the website, not the Android app (#153).
  const admin = useAdminSession({ enabled: Boolean(name) && !isNativeApp() });

  // Logging out on purpose starts fresh: go to the login screen WITHOUT remembering the current
  // page, so the next login lands in the lobby (not back in an old game).
  function onLogout() {
    logout();
    navigate('/', { replace: true });
  }

  // The lobby is the home page. Logged out, "/" shows the login screen instead.
  const home = name ? '/lobby' : '/';
  const showBack = Boolean(name) && location.pathname !== '/lobby';

  // Back = the previous page in this app. Opened straight from a link (nothing before it in
  // this tab's history), there is no previous page, so it goes home.
  function onBack() {
    if (location.key === 'default') navigate(home);
    else navigate(-1);
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-stone-700 px-3 py-2 sm:px-6 sm:py-3">
      <div className="flex items-center gap-3">
        {showBack && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="Back"
            title="Back"
            className="px-2 text-lg leading-none"
          >
            ←
          </Button>
        )}
        <Link to={home} className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <img src="/favicon.svg" alt="" width={28} height={28} className="h-7 w-7" />
          QuickChess
        </Link>
        <AppVersion onCheck={() => void updater.check({ byHand: true })} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:gap-x-4">
        {name && (
          <>
            <Link to="/lobby" className="text-stone-300 hover:text-amber-300">
              Lobby
            </Link>
            <Link to="/past-games" className="text-stone-300 hover:text-amber-300">
              Past games
            </Link>
            <Link to="/insights" className="text-stone-300 hover:text-amber-300">
              Insights
            </Link>
            <GetTheAppLink className="text-stone-300 hover:text-amber-300" />
            {admin.data && (
              <Link to="/admin" className="text-stone-300 hover:text-amber-300">
                Admin
              </Link>
            )}
          </>
        )}
        {/* For everyone, logged in or not: the docs are public. */}
        <Link to="/docs" className="text-stone-300 hover:text-amber-300">
          Docs
        </Link>
        {name && (
          <>
            {/* Phones: the name is in the lobby; the header keeps room for the links. */}
            <span className="hidden sm:inline">{name}</span>
            <Button size="sm" onClick={onLogout}>
              Log out
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
