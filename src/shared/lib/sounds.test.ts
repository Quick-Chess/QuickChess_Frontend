/**
 * Game sounds (#116): which notes each sound plays, the mute setting, and the browser rules
 * (no Web Audio; audio locked until the first tap). Web Audio is faked; every created node is
 * recorded so the tests can see what would be heard.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Played {
  kind: 'note' | 'knock';
  freq?: number;
  type?: string;
  volume?: number;
  filter?: number;
}

let played: Played[];
let contexts: FakeAudioContext[];

class FakeParam {
  value = 0;
  setValueAtTime() {}
  exponentialRampToValueAtTime(value: number) {
    this.peak = Math.max(this.peak, value);
  }
  peak = 0;
}

class FakeAudioContext {
  static startState: AudioContextState = 'running';
  state: AudioContextState = FakeAudioContext.startState;
  currentTime = 1;
  sampleRate = 8000;
  destination = {};
  // Like a browser: the context runs only once the resume promise settles.
  resume = vi.fn(() =>
    Promise.resolve().then(() => {
      this.state = 'running';
    }),
  );
  constructor() {
    contexts.push(this);
  }
  createOscillator() {
    const osc = {
      type: 'sine',
      frequency: { value: 0 },
      connect: (gain: { gain: FakeParam }) => ({
        connect: () => {
          played.push({
            kind: 'note',
            freq: osc.frequency.value,
            type: osc.type,
            volume: gain.gain.peak,
          });
        },
      }),
      start: vi.fn(),
      stop: vi.fn(),
    };
    return osc;
  }
  createGain() {
    return { gain: new FakeParam(), connect: () => ({ connect: () => {} }) };
  }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  createBiquadFilter() {
    return { type: '', frequency: { value: 0 } };
  }
  createBufferSource() {
    const source = {
      buffer: undefined as unknown,
      connect: (filter: { frequency: { value: number } }) => ({
        connect: (gain: { gain: FakeParam }) => ({
          connect: () =>
            played.push({ kind: 'knock', filter: filter.frequency.value, volume: gain.gain.value }),
        }),
      }),
      start: vi.fn(),
    };
    return source;
  }
}

/** A fresh copy of the module (its audio context and unlock listener are module state). */
async function loadSounds() {
  vi.resetModules();
  return import('./sounds.ts');
}

beforeEach(() => {
  played = [];
  contexts = [];
  FakeAudioContext.startState = 'running';
  localStorage.clear();
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  // Each test loads its own copy of the module, which waits for a first tap to unlock audio:
  // tap once so those listeners remove themselves and don't answer the next test's taps.
  window.dispatchEvent(new Event('pointerdown'));
  vi.unstubAllGlobals();
});

describe('what each sound plays', () => {
  it.each([
    ['move', [{ kind: 'note', freq: 220, type: 'triangle' }]],
    [
      'capture',
      [
        { kind: 'knock', filter: 1400, volume: 0.6 },
        { kind: 'note', freq: 160, type: 'triangle' },
      ],
    ],
    [
      'check',
      [
        { kind: 'note', freq: 880, type: 'square' },
        { kind: 'note', freq: 1175, type: 'square' },
      ],
    ],
    [
      'start',
      [
        { kind: 'note', freq: 523.25, type: 'sine' },
        { kind: 'note', freq: 783.99, type: 'sine' },
      ],
    ],
    ['win', [523.25, 659.25, 783.99, 1046.5].map((freq) => ({ kind: 'note', freq, type: 'sine' }))],
    ['lose', [392, 349.23, 293.66].map((freq) => ({ kind: 'note', freq, type: 'triangle' }))],
    ['draw', [440, 440].map((freq) => ({ kind: 'note', freq, type: 'triangle' }))],
  ] as const)('%s', async (kind, expected) => {
    const { playSound } = await loadSounds();
    playSound(kind);
    expect(played).toMatchObject(expected);
  });

  it('notes fade in to a quiet peak (never full volume)', async () => {
    const { playSound } = await loadSounds();
    playSound('win');
    for (const note of played) expect(note.volume).toBeGreaterThan(0);
    for (const note of played) expect(note.volume).toBeLessThanOrEqual(0.35);
  });

  it('one audio context is reused for every sound', async () => {
    const { playSound } = await loadSounds();
    playSound('move');
    playSound('check');
    expect(contexts).toHaveLength(1);
  });
});

describe('browser rules', () => {
  it('a browser without Web Audio plays nothing and does not fail', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { playSound } = await loadSounds();
    expect(() => playSound('win')).not.toThrow();
    expect(played).toEqual([]);
  });

  it('audio locked until a tap: asks to resume and stays silent for now', async () => {
    FakeAudioContext.startState = 'suspended';
    const { playSound } = await loadSounds();
    playSound('move');
    expect(contexts[0]!.resume).toHaveBeenCalled();
    expect(played).toEqual([]);
  });

  it('a resume that is refused is ignored', async () => {
    class RefusingContext extends FakeAudioContext {
      override state: AudioContextState = 'suspended';
      override resume = vi.fn(() => Promise.reject(new Error('not allowed')));
    }
    vi.stubGlobal('AudioContext', RefusingContext);
    const { playSound } = await loadSounds();
    expect(() => playSound('capture')).not.toThrow();
    await Promise.resolve();
    expect(contexts[0]!.resume).toHaveBeenCalled();
    expect(played).toEqual([]);
  });

  it('the first tap or key press unlocks audio, once', async () => {
    FakeAudioContext.startState = 'suspended';
    await loadSounds();
    expect(contexts).toHaveLength(0); // nothing until the player interacts

    window.dispatchEvent(new Event('pointerdown'));
    expect(contexts).toHaveLength(1);
    expect(contexts[0]!.resume).toHaveBeenCalledOnce();

    window.dispatchEvent(new Event('keydown'));
    expect(contexts[0]!.resume).toHaveBeenCalledOnce(); // the listeners removed themselves
  });
});

describe('mute', () => {
  it('sound is on by default; muted plays nothing; unmuting plays again', async () => {
    const { isMuted, playSound, setMuted } = await loadSounds();
    expect(isMuted()).toBe(false);

    setMuted(true);
    expect(isMuted()).toBe(true);
    playSound('move');
    expect(played).toEqual([]);

    setMuted(false);
    playSound('move');
    expect(played).toHaveLength(1);
  });

  it('keeps the original storage meaning: "1" means muted; unmuted removes the key', async () => {
    const { setMuted } = await loadSounds();
    setMuted(true);
    expect(localStorage.getItem('quickchess.muted')).toBe('1');
    setMuted(false);
    expect(localStorage.getItem('quickchess.muted')).toBeNull();
  });

  it('a choice saved earlier is kept', async () => {
    localStorage.setItem('quickchess.muted', '1');
    const { isMuted } = await loadSounds();
    expect(isMuted()).toBe(true);
  });

  it('useMuted follows changes', async () => {
    const { setMuted, useMuted } = await loadSounds();
    const { result } = renderHook(() => useMuted());
    expect(result.current).toBe(false);
    act(() => setMuted(true));
    expect(result.current).toBe(true);
  });
});
