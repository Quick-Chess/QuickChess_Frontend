/**
 * The lobby: create a game (choosing a color) or join one by its ID (or a pasted game link).
 * Both lead to /game/<ID>. Or play the computer (when the server offers it). Your game, waiting or
 * being played, is at the top (CurrentGame): logging in lands here, never straight in the game
 * (#163). Finished games and the win/loss record are on Past games (header link).
 */
import { displayName, useSession } from '../../auth/index.ts';
import { PlayComputerCard } from '../../bot/index.ts';
import { GetTheAppBanner } from '../../download/index.ts';
import { PageHeader } from '../../../shared/ui/index.ts';
import { CreateGameForm } from './CreateGameForm.tsx';
import { CurrentGame } from './CurrentGame.tsx';
import { JoinGameForm } from './JoinGameForm.tsx';

export default function LobbyPage() {
  const { session, logout } = useSession();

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

      <CurrentGame />

      <GetTheAppBanner />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <CreateGameForm onAuthFailed={logout} />
        <JoinGameForm onAuthFailed={logout} />
        {/* Only when the server has bot games on (#59). */}
        <PlayComputerCard />
      </div>
    </section>
  );
}
