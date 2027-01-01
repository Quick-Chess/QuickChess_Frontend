/**
 * Who is logged in, and the screens for logging in: the session (from GET /me), the login and
 * sign-up screens, the guard for pages that need a login, and the header. Import only from here.
 */
export { authApi } from './api/authApi.ts';
export { authKeys } from './api/queryKeys.ts';
export {
  displayName,
  invitedGameId,
  isSessionPending,
  signOutReasonOf,
  useReturnTo,
  useSession,
  type ReturnTo,
  type Session,
  type SessionActions,
  type SignOutReason,
} from './session/session.ts';
export { RequireSession } from './session/RequireSession.tsx';
export { SessionPending } from './session/SessionPending.tsx';
export { SessionProvider } from './session/SessionProvider.tsx';
export { Header } from './ui/Header.tsx';
export { default as LoginPage } from './ui/LoginPage.tsx';
export { default as SignupPage } from './ui/SignupPage.tsx';
export { default as VerifyEmailPage } from './ui/VerifyEmailPage.tsx';
