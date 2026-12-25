/**
 * The engine for an analysis screen (GitHub issue #129; the screen itself is #130). Mounting the
 * screen loads the engine; leaving it disposes it (every search is cancelled and the worker
 * ends). While the page is hidden, or the battery is low and not charging, the running search
 * is stopped and `paused` says why: the screen asks again when it's false.
 */
import { useEffect, useRef, useState } from 'react';
import { isAndroid } from '../../../shared/lib/platform.ts';
import {
  deviceBudget,
  shouldSaveBattery,
  type DeviceBudget,
  type DeviceInfo,
} from '../engine/deviceBudget.ts';
import { loadDeviceEngine, reportEngineUnavailable } from '../engine/loadDeviceEngine.ts';
import type { DeviceEngine } from '../engine/types.ts';

export type PauseReason = 'hidden' | 'battery';

export type DeviceEngineState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; engine: DeviceEngine; budget: DeviceBudget; paused: PauseReason | null };

export interface UseDeviceEngineOptions {
  /** Tests pass one that returns a `FakeDeviceEngine`. */
  load?: () => Promise<DeviceEngine>;
  device?: DeviceInfo;
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
}

interface NavigatorWithExtras {
  deviceMemory?: number;
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
}

function readDevice(): DeviceInfo {
  const nav = navigator as Navigator & NavigatorWithExtras;
  return {
    hardwareConcurrency: nav.hardwareConcurrency || undefined,
    deviceMemory: nav.deviceMemory,
    android: isAndroid(),
  };
}

function browserGetBattery() {
  const nav = navigator as Navigator & NavigatorWithExtras;
  return nav.getBattery ? () => nav.getBattery!() : undefined;
}

export function useDeviceEngine(options: UseDeviceEngineOptions = {}): DeviceEngineState {
  // Read once: the screen's choices shouldn't restart the engine on every render.
  const optionsRef = useRef(options);
  const [engine, setEngine] = useState<DeviceEngine | null | 'unavailable'>(null);
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');
  const [saveBattery, setSaveBattery] = useState(false);
  // Read once, on mount, like the rest of the options.
  const [budget] = useState(() => deviceBudget(options.device ?? readDevice()));

  useEffect(() => {
    let left = false;
    let loaded: DeviceEngine | undefined;
    (optionsRef.current.load ?? loadDeviceEngine)().then(
      (ready) => {
        if (left) ready.dispose();
        else {
          loaded = ready;
          setEngine(ready);
        }
      },
      (error: unknown) => {
        reportEngineUnavailable(error);
        if (!left) setEngine('unavailable');
      },
    );
    return () => {
      left = true;
      loaded?.dispose();
    };
  }, []);

  useEffect(() => {
    const getBattery = optionsRef.current.getBattery ?? browserGetBattery();
    let left = false;
    const checkBattery = () =>
      void shouldSaveBattery(getBattery).then((save) => {
        if (!left) setSaveBattery(save);
      });
    const onVisibility = () => {
      const nowHidden = document.visibilityState === 'hidden';
      setHidden(nowHidden);
      if (!nowHidden) checkBattery();
    };
    checkBattery();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const paused: PauseReason | null = hidden ? 'hidden' : saveBattery ? 'battery' : null;
  const ready = engine !== null && engine !== 'unavailable' ? engine : undefined;

  // Pausing stops the running search; the screen starts it again when `paused` is null.
  useEffect(() => {
    if (ready && paused) ready.stop();
  }, [ready, paused]);

  if (engine === null) return { status: 'loading' };
  if (engine === 'unavailable') return { status: 'unavailable' };
  return { status: 'ready', engine: engine, budget, paused };
}
