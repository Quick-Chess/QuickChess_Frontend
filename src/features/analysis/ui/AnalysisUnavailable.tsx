/**
 * What an analysis screen shows when the engine can't run on this device (GitHub issue #129):
 * no WebAssembly or workers, or the engine failed to start. A plain note, never a crash; the
 * reason was already logged once (`reportEngineUnavailable`).
 */
import { Alert } from '../../../shared/ui/index.ts';

export const ANALYSIS_UNAVAILABLE = "Analysis isn't available on this device";

export function AnalysisUnavailable() {
  return <Alert tone="neutral">{ANALYSIS_UNAVAILABLE}.</Alert>;
}
