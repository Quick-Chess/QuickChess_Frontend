/** A count's noun (#190): "game" for 1, "games" otherwise; `many` for irregular plurals ("losses"). */
export function noun(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many;
}

/** "1 move", "31 moves". */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${count} ${noun(count, one, many)}`;
}
