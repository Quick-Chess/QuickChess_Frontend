/** The test engine (#129) behaves like the real one where tests rely on it. */
import { describe, expect, it, vi } from 'vitest';
import { FakeDeviceEngine } from './FakeDeviceEngine.ts';
import { EngineUnavailableError, InvalidFenError, SearchCancelledError } from './types.ts';

const FEN = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';
const LINES = [{ multiPv: 1, depth: 12, evalCp: 480, pv: ['e8d7'] }];

describe('FakeDeviceEngine', () => {
  it("answers a FEN's scripted result, streamed once, and records the call", async () => {
    const engine = new FakeDeviceEngine({
      results: { [FEN]: { depth: 12, lines: LINES, bestMove: 'e8d7' } },
    });
    const onUpdate = vi.fn();

    const result = await engine.analyse(FEN, { depth: 12, onUpdate });

    expect(result).toEqual({ fen: FEN, depth: 12, lines: LINES, bestMove: 'e8d7' });
    expect(onUpdate).toHaveBeenCalledWith({ fen: FEN, depth: 12, lines: LINES });
    expect(engine.calls).toEqual([{ fen: FEN, options: { depth: 12, onUpdate } }]);
  });

  it('hold: searches run until finishAll(), stop() cancels them', async () => {
    const engine = new FakeDeviceEngine({ hold: true });
    const first = engine.analyse(FEN);
    expect(engine.running).toEqual([FEN]);

    engine.stop();

    await expect(first).rejects.toThrow(SearchCancelledError);
    expect(engine.running).toEqual([]);
    const second = engine.analyse(FEN);
    engine.finishAll();
    await expect(second).resolves.toMatchObject({ fen: FEN });
  });

  it('a signal cancels', async () => {
    const engine = new FakeDeviceEngine({ hold: true });
    const controller = new AbortController();
    const search = engine.analyse(FEN, { signal: controller.signal });

    controller.abort();

    await expect(search).rejects.toThrow(SearchCancelledError);
  });

  it('failInit, a bad FEN and dispose fail like the real engine', async () => {
    await expect(new FakeDeviceEngine({ failInit: true }).init()).rejects.toThrow(
      EngineUnavailableError,
    );
    const engine = new FakeDeviceEngine();
    await expect(engine.analyse('nonsense')).rejects.toThrow(InvalidFenError);
    engine.dispose();
    await expect(engine.analyse(FEN)).rejects.toThrow(EngineUnavailableError);
  });
});
