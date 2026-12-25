/**
 * "Assisted": takebacks or hints were used, so the game doesn't count in the record (#94, #128).
 * Shared by the live game and the saved games (Past games and the replay).
 */
import { Badge } from '../../../shared/ui/index.ts';

export function AssistedBadge() {
  return (
    <Badge tone="accent" className="uppercase">
      <span title="Takebacks or hints were used, so this game doesn't count in your record">
        Assisted
      </span>
    </Badge>
  );
}
