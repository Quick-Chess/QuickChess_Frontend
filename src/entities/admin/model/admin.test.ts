/** The admin answers' schemas (#153, #175): the parts that aren't plain copies of the backend's types. */
import { describe, expect, it } from 'vitest';
import {
  BOTS_LIVE,
  botStats,
  LIVE,
  logSummary,
  NO_BOT_GAMES,
} from '../../../features/admin/testData.ts';
import { adminLiveSchema, botStatsSchema, logSummarySchema } from './admin.ts';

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
  it('reads the bot numbers (#175)', () => {
    const parsed = adminLiveSchema.parse(LIVE);
    expect(parsed.bots.engine.state).toBe('ready');
    expect(parsed.bots.last24h.startedByLevel).toEqual({ '1': 10, '3': 22, '8': 5, custom: 3 });
  });

  it('an engine not started yet: no version, a reason', () => {
    const bots = {
      ...BOTS_LIVE,
      engine: { ...BOTS_LIVE.engine, state: 'unavailable', version: null, reason: 'no binary' },
    };
    expect(adminLiveSchema.parse({ ...LIVE, bots }).bots.engine.version).toBeNull();
  });

  it('refuses an engine state it does not know', () => {
    const bots = { ...BOTS_LIVE, engine: { ...BOTS_LIVE.engine, state: 'asleep' } };
    expect(adminLiveSchema.safeParse({ ...LIVE, bots }).success).toBe(false);
  });

  it("reads the backend's real answer (from an end-to-end run): playersInGames is { players, connections }", () => {
    const answer = JSON.parse(
      '{"serverStartedAt":"2027-01-01T07:37:00.887Z","games":{"waiting":2,"active":12,"publicGames":2,"maxLiveGames":200,"startedSinceServerStart":58,"finishedSinceServerStart":46},"playersInGames":{"players":0,"connections":0},"spectators":0,"bots":{"enabled":true,"engine":{"state":"ready","reason":null,"kind":"fake","version":"Fake engine","size":1,"started":1,"busy":0,"queued":0,"restartsLastMinute":0,"restartsLast24h":0},"games":{"active":3,"maxBotGames":50,"searching":0},"last24h":{"started":99,"startedByLevel":{"1":58,"3":41},"startedByCharacter":{"juno":41,"pip":58},"aborted":33}}}',
    ) as unknown;
    const parsed = adminLiveSchema.parse(answer);
    expect(parsed.playersInGames).toEqual({ players: 0, connections: 0 });
    expect(parsed.bots.engine.version).toBe('Fake engine');
    expect(adminLiveSchema.safeParse({ ...(answer as object), playersInGames: 3 }).success).toBe(
      false,
    );
  });
});

describe('botStatsSchema (#175)', () => {
  it('reads the totals, the opponents (character and level may be null) and the days', () => {
    const parsed = botStatsSchema.parse(botStats());
    expect(parsed.totals.completionRate).toBe(0.9);
    expect(parsed.byOpponent[1]).toMatchObject({ characterId: null, level: null, games: 10 });
    expect(parsed.perDay).toHaveLength(1);
  });

  it('no games: the rates and averages are null', () => {
    const parsed = botStatsSchema.parse(botStats(NO_BOT_GAMES));
    expect(parsed.totals).toMatchObject({
      games: 0,
      completionRate: null,
      abortRate: null,
      averageHints: null,
      averageTakebacks: null,
      assistedShare: null,
    });
  });

  it('refuses a range the screen does not offer', () => {
    expect(botStatsSchema.safeParse(botStats({ range: '1y' as never })).success).toBe(false);
  });
});
