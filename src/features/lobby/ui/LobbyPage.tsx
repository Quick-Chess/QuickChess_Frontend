/**
 * The lobby (#204): Play (paired with whoever is looking, backend #242), Private game (a game by
 * link or code), Spectate (#203), Play vs computer (when the server offers it), and "Have a code?"
 * to join a game by its ID (or a pasted link). Games open at /game/<ID>. Your game, waiting or
 * being played, is at the top (CurrentGame): logging in lands here, never straight in the game
 * (#163). Finished games and the win/loss record are on Past games (header link).
 */
import { useState } from 'react';
import { useLocation } from 'react-router';
import { displayName, useSession } from '../../auth/index.ts';
import { PlayComputerCard } from '../../bot/index.ts';
import { GetTheAppBanner } from '../../download/index.ts';
import { lobbyNoticeFrom } from '../../live-game/index.ts';
import { PlayCard } from '../../play/index.ts';
import { SpectateCard } from '../../spectate/index.ts';
import { Alert, PageHeader } from '../../../shared/ui/index.ts';
import { CreateGameForm } from './CreateGameForm.tsx';
import { CurrentGame } from './CurrentGame.tsx';
import { JoinGameForm } from './JoinGameForm.tsx';

export default function LobbyPage() {
  const { session, logout } = useSession();
  // "Search cancelled." and the like, from the page you came from (frontend #202): read once.
  const location = useLocation();
  const [notice] = useState(() => lobbyNoticeFrom(location.state));

  return (
    <section className="space-y-8">
      <PageHeader
        title="Lobby"
        description={
          <>
            Playing as <span className="font-semibold text-ink">{displayName(session)}</span>. Games
            are 10 minutes per player.
          </>
        }
      />

      <Alert tone="neutral">{notice}</Alert>

      <CurrentGame />

      <GetTheAppBanner />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlayCard />
        <CreateGameForm onAuthFailed={logout} />
        <SpectateCard />
        {/* Only when the server has bot games on (#59). */}
        <PlayComputerCard />
        <JoinGameForm />
      </div>
    </section>
  );
}
