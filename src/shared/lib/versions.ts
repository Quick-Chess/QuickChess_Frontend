/**
 * Compare two "major.minor.patch" versions number by number (1.10.0 > 1.9.0), ignoring a suffix
 * such as "-debug": negative if a < b, 0 if equal, positive if a > b. Same rule as the backend's
 * MIN_ANDROID_VERSION check (backend #100).
 */
export function compareVersions(a: string, b: string): number {
  const parts = (version: string) =>
    version
      .split(/[-+]/)[0]!
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const partsA = parts(a);
  const partsB = parts(b);
  for (let i = 0; i < 3; i++) {
    const difference = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** The first "x.y.z" in a text such as a release title, if any. */
export function findVersion(text: string): string | undefined {
  return /(?<![\d.])(\d{1,5}\.\d{1,5}\.\d{1,5})(?![\d.])/.exec(text)?.[1];
}
