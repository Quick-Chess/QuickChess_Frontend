/**
 * The engine's credit (#62; backend #63's licence requirement): its name, project, licence and
 * source, under the Play vs computer setup. The docs' Credits section says the same. Links leave
 * the app: in the Android app they open in the browser (NativeAppShell).
 */
import { Link } from 'react-router';

const LINK = 'text-accent-strong underline';

export function StockfishCredit(props: { engineName?: string }) {
  return (
    <p className="text-xs text-ink-subtle">
      The computer is{' '}
      <a
        href="https://stockfishchess.org"
        target="_blank"
        rel="noopener noreferrer"
        className={LINK}
      >
        {props.engineName ?? 'Stockfish'}
      </a>
      , free software under the{' '}
      <a
        href="https://www.gnu.org/licenses/gpl-3.0.html"
        target="_blank"
        rel="noopener noreferrer"
        className={LINK}
      >
        GNU GPL v3
      </a>{' '}
      (
      <a
        href="https://github.com/official-stockfish/Stockfish"
        target="_blank"
        rel="noopener noreferrer"
        className={LINK}
      >
        source code
      </a>
      ).{' '}
      <Link to="/docs/user-guide#credits" className={LINK}>
        Credits
      </Link>
    </p>
  );
}
