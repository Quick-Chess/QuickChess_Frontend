/** The admin answers' schemas (#153): the parts that aren't plain copies of the backend's types. */
import { describe, expect, it } from 'vitest';
import { logSummary } from '../../../features/admin/testData.ts';
import { adminLiveSchema, logSummarySchema } from './admin.ts';

describe('logSummarySchema', () => {
  it.each([
    ['2026-12-31 23:10:00.123+00', '2026-12-31T23:10:00.123+00:00'],
    ['2026-12-31 23:10:00+05:30', '2026-12-31T23:10:00+05:30'],
    ['2026-12-31T23:10:00.123Z', '2026-12-31T23:10:00.123Z'],
  ])("a problem's lastTime in the database's text %s → ISO %s", (lastTime, iso) => {
    const summary = logSummary();
    const parsed = logSummarySchema.parse({
      ...summary,
      problems: [{ ...summary.problems[0], lastTime }],
    });
    expect(parsed.problems[0]!.lastTime).toBe(iso);
    expect(Number.isNaN(Date.parse(parsed.problems[0]!.lastTime))).toBe(false);
  });

  it('refuses a time it cannot read', () => {
    const summary = logSummary();
    const result = logSummarySchema.safeParse({
      ...summary,
      problems: [{ ...summary.problems[0], lastTime: 'yesterday' }],
    });
    expect(result.success).toBe(false);
  });
});

describe('adminLiveSchema', () => {
  it('keeps what the Overview shows and ignores the rest (bots: #175)', () => {
    const parsed = adminLiveSchema.parse({
      serverStartedAt: '2026-12-30T10:00:00.000Z',
      games: {
        waiting: 0,
        active: 0,
        publicGames: 0,
        maxLiveGames: 500,
        startedSinceServerStart: 0,
        finishedSinceServerStart: 0,
      },
      playersInGames: 0,
      spectators: 0,
      bots: { enabled: true },
    });
    expect(parsed).not.toHaveProperty('bots');
  });
});
