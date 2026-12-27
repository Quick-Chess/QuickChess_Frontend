/** A username's profile page (#182). Any printable character is allowed in a username. */
export function profileLink(username: string): string {
  return `/players/${encodeURIComponent(username)}`;
}
