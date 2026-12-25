/**
 * Analysing finished games on the player's device (GitHub issues #129 and #130, part of #9).
 * Import only from here. The engine itself (`StockfishEngine`) is never imported directly: it
 * arrives through `loadDeviceEngine()`'s dynamic import, so it stays out of the main bundle.
 */
export {
  deviceBudget,
  isWeakDevice,
  NORMAL_BUDGET,
  shouldSaveBattery,
  WEAK_BUDGET,
  type DeviceBudget,
  type DeviceInfo,
} from './engine/deviceBudget.ts';
export { ENGINE_SOURCE, ENGINE_VERSION } from './engine/engineFiles.ts';
export {
  canRunDeviceEngine,
  loadDeviceEngine,
  reportEngineUnavailable,
} from './engine/loadDeviceEngine.ts';
export {
  EngineUnavailableError,
  InvalidFenError,
  SearchCancelledError,
  type AnalyseOptions,
  type AnalysisLine,
  type AnalysisResult,
  type AnalysisUpdate,
  type DeviceEngine,
} from './engine/types.ts';
export {
  useDeviceEngine,
  type DeviceEngineState,
  type PauseReason,
  type UseDeviceEngineOptions,
} from './model/useDeviceEngine.ts';
export { ANALYSIS_UNAVAILABLE, AnalysisUnavailable } from './ui/AnalysisUnavailable.tsx';
export { setAnalysisServices, type AnalysisServices } from './model/services.ts';
export { createMemoryCache, type AnalysisCache } from './model/analysisCache.ts';

/** The analysis screen (#130), loaded only when opened: React.lazy(loadAnalysisPage) in routes.tsx. */
export const loadAnalysisPage = () => import('./ui/AnalysisPage.tsx');
