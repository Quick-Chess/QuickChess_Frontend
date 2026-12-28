/** The lobby's Spectate card (#203): opens the list of live games anyone may watch. */
import { Link } from 'react-router';
import { buttonClassName, Card } from '../../../shared/ui/index.ts';

export function SpectateCard() {
  return (
    <Card title="Spectate">
      <p className="text-sm text-ink-muted">Watch games being played right now.</p>
      <Link to="/spectate" className={buttonClassName({ variant: 'primary', fullWidth: true })}>
        Spectate
      </Link>
    </Card>
  );
}
