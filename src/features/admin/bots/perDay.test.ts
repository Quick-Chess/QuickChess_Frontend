import { describe, expect, it } from 'vitest';
import { gamesPerDay } from './perDay.ts';

const DAY_MS = 86_400_000;

describe('gamesPerDay (#175)', () => {
  it('fills the days without games with 0, from the range start to today (UTC)', () => {
    const from = '2026-12-25T12:00:00.000Z';
    const now = Date.parse('2027-01-01T12:00:00.000Z');
    const dec27 = Date.parse('2026-12-27T00:00:00.000Z') / 1000;
    const days = gamesPerDay([{ start: dec27, games: 4 }], from, now, 0);

    expect(days).toHaveLength(8); // 25 Dec … 1 Jan
    expect(days[0]).toEqual({ t: Date.parse('2026-12-25T00:00:00.000Z'), games: 0 });
    expect(days[2]).toEqual({ t: dec27 * 1000, games: 4 });
    expect(days.at(-1)?.t).toBe(Date.parse('2027-01-01T00:00:00.000Z'));
    expect(days.every((d, i) => i === 0 || d.t - days[i - 1]!.t === DAY_MS)).toBe(true);
  });

  it("days start at the viewer's midnight (India, +5:30), as the backend's do", () => {
    const offset = 330;
    const from = '2026-12-31T20:00:00.000Z'; // 1 Jan 01:30 in India
    const now = Date.parse('2027-01-01T20:00:00.000Z'); // 2 Jan 01:30 in India
    // 1 Jan 00:00 in India = 31 Dec 18:30 UTC.
    const jan1 = Date.parse('2026-12-31T18:30:00.000Z') / 1000;
    const days = gamesPerDay([{ start: jan1, games: 2 }], from, now, offset);

    expect(days).toEqual([
      { t: jan1 * 1000, games: 2 },
      { t: jan1 * 1000 + DAY_MS, games: 0 },
    ]);
  });

  it('no games: every day is 0', () => {
    const days = gamesPerDay(
      [],
      '2026-12-02T00:00:00.000Z',
      Date.parse('2027-01-01T00:00:00.000Z'),
      0,
    );
    expect(days).toHaveLength(31);
    expect(days.every((d) => d.games === 0)).toBe(true);
  });

  it("keeps a day outside the span (the server's clock ahead), never drops games", () => {
    const tomorrow = Date.parse('2027-01-02T00:00:00.000Z') / 1000;
    const days = gamesPerDay(
      [{ start: tomorrow, games: 1 }],
      '2026-12-31T12:00:00.000Z',
      Date.parse('2027-01-01T12:00:00.000Z'),
      0,
    );
    expect(days.map((d) => d.games)).toEqual([0, 0, 1]);
  });
});
