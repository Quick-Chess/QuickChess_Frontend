/**
 * How hard the engine may work on this device (GitHub issue #129). A weak device (few cores,
 * little memory, or an Android phone with little memory) gets shallower, shorter searches and
 * one line, so analysing a game doesn't freeze or drain it.
 *
 * Battery: no browser reports the system's battery saver. The closest signal is the Battery
 * Status API (Chrome and the Android app's WebView; not Safari or Firefox): not charging and at
 * 20 % or less counts as "save battery", and analysis waits. Where the API is missing we assume
 * the battery is fine.
 */

export interface DeviceBudget {
  weak: boolean;
  /** Depth per position (plies). */
  depth: number;
  /** Time per position: the search stops at whichever of depth and time comes first. */
  movetimeMs: number;
  /** How many best lines to show. */
  multiPv: number;
}

export const NORMAL_BUDGET: DeviceBudget = {
  weak: false,
  depth: 18,
  movetimeMs: 1_000,
  multiPv: 3,
};
export const WEAK_BUDGET: DeviceBudget = { weak: true, depth: 12, movetimeMs: 400, multiPv: 1 };

/** What the budget is read from (`navigator` and `isAndroid()` in the app; plain values in tests). */
export interface DeviceInfo {
  hardwareConcurrency?: number;
  /** Chrome only: GiB, rounded (0.25 … 8). */
  deviceMemory?: number;
  android?: boolean;
}

export function isWeakDevice({ hardwareConcurrency, deviceMemory, android }: DeviceInfo): boolean {
  if (hardwareConcurrency !== undefined && hardwareConcurrency <= 4) return true;
  if (deviceMemory !== undefined && deviceMemory <= 2) return true;
  return android === true && deviceMemory !== undefined && deviceMemory <= 4;
}

export function deviceBudget(info: DeviceInfo): DeviceBudget {
  return isWeakDevice(info) ? WEAK_BUDGET : NORMAL_BUDGET;
}

interface BatteryLike {
  charging: boolean;
  /** 0 … 1 */
  level: number;
}

export const LOW_BATTERY_LEVEL = 0.2;

/** True when the battery is low and not charging. False when the browser doesn't say. */
export async function shouldSaveBattery(
  getBattery: (() => Promise<BatteryLike>) | undefined,
): Promise<boolean> {
  if (!getBattery) return false;
  try {
    const battery = await getBattery();
    return !battery.charging && battery.level <= LOW_BATTERY_LEVEL;
  } catch {
    return false;
  }
}
