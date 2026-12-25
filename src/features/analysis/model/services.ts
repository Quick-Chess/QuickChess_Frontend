/**
 * What the analysis screen uses from outside (GitHub issue #130): the engine and the cache. The
 * app uses the real ones; tests swap in a `FakeDeviceEngine` and a memory cache with
 * `setAnalysisServices` (the screen is reached through the app's routes, so there is no place
 * for a provider).
 */
import type { DeviceInfo } from '../engine/deviceBudget.ts';
import { loadDeviceEngine } from '../engine/loadDeviceEngine.ts';
import type { DeviceEngine } from '../engine/types.ts';
import { createIndexedDbCache, type AnalysisCache } from './analysisCache.ts';

export interface AnalysisServices {
  loadEngine: () => Promise<DeviceEngine>;
  cache: AnalysisCache;
  /** The device to budget for, and its battery (tests; the app reads the browser's). */
  device?: DeviceInfo;
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
}

let services: AnalysisServices | undefined;

export function getAnalysisServices(): AnalysisServices {
  services ??= { loadEngine: loadDeviceEngine, cache: createIndexedDbCache() };
  return services;
}

/** Tests only: replace the services (undefined → the real ones again). */
export function setAnalysisServices(replacement: AnalysisServices | undefined): void {
  services = replacement;
}
