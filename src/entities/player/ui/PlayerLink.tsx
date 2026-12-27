/**
 * A player's name that opens their profile (#182, Quick-Chess/QuickChess_Backend#202). `profile`
 * is the username to link to: given by public replays and profiles; else the name itself (live
 * games and Past games send the username as the name). null: no profile to open (the computer,
 * or a banned or removed account), so plain text.
 */
import { Link } from 'react-router';
import { profileLink } from '../model/profileLink.ts';

export function PlayerLink(props: { name: string; profile?: string | null; className?: string }) {
  const { name, profile = name, className = 'font-medium' } = props;
  if (profile === null) return <span className={className}>{name}</span>;
  return (
    <Link
      to={profileLink(profile)}
      className={`${className} underline decoration-dotted underline-offset-4 hover:decoration-solid`}
    >
      {name}
    </Link>
  );
}
