/** The login and sign-up screens' frame, built from the UI kit (src/shared/ui). */
import type { ReactNode } from 'react';
import { Alert, Card } from '../../../shared/ui/index.ts';

/** Shown above the login / sign-up form when the visitor opened a shared game link. */
export function InviteNote({ gameId, children }: { gameId: string; children: ReactNode }) {
  return (
    <Alert tone="accent" announce={false}>
      You've been invited to game <span className="font-mono">{gameId}</span>. {children}
    </Alert>
  );
}

/** The centered card the login and sign-up forms sit in. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card as="section" className="mx-auto mt-10 max-w-sm space-y-6">
      <h1 className="text-center text-2xl font-semibold">{title}</h1>
      {children}
    </Card>
  );
}
