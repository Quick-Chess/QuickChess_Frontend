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
      playersInGames: { players: 0, connections: 0 },
      spectators: 0,
      bots: { enabled: true },
    });
    expect(parsed).not.toHaveProperty('bots');
  });

  it("reads the backend's real answer (from an end-to-end run): playersInGames is { players, connections }", () => {
    const answer = JSON.parse(
      '{"serverStartedAt":"2027-01-01T07:37:00.887Z","games":{"waiting":2,"active":12,"publicGames":2,"maxLiveGames":200,"startedSinceServerStart":58,"finishedSinceServerStart":46},"playersInGames":{"players":0,"connections":0},"spectators":0,"bots":{"enabled":true,"engine":{"state":"ready","reason":null,"kind":"fake","version":"Fake engine","size":1,"started":1,"busy":0,"queued":0,"restartsLastMinute":0,"restartsLast24h":0},"games":{"active":3,"maxBotGames":50,"searching":0},"last24h":{"started":99,"startedByLevel":{"1":58,"3":41},"startedByCharacter":{"juno":41,"pip":58},"aborted":33}}}',
    ) as unknown;
    expect(adminLiveSchema.parse(answer).playersInGames).toEqual({ players: 0, connections: 0 });
    expect(adminLiveSchema.safeParse({ ...(answer as object), playersInGames: 3 }).success).toBe(
      false,
    );
  });
});
