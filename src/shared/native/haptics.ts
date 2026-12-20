/**
 * Vibration (GitHub issue #73). In the Android app: Capacitor Haptics (the phone's own haptic
 * patterns, which follow the system "touch vibration" setting). In an Android browser:
 * navigator.vibrate. On an iPhone's web pages there is no vibration API: nothing happens.
 *
 * Called only through shared/lib/feedback.ts.
 */
import { isNativeApp } from '../lib/platform.ts';

export type HapticKind = 'light' | 'medium' | 'warning' | 'success' | 'error';

/** The web fallback: milliseconds of vibration and pause, alternating. */
const WEB_PATTERNS: Record<HapticKind, number | number[]> = {
  light: 15,
  medium: 30,
  warning: [30, 60, 30],
  success: [40, 60, 40, 60, 90],
  error: [80, 40, 80],
};

/** Whether this device can vibrate for the app (decides if the Vibration toggle is shown). */
export function canVibrate(): boolean {
  return (
    isNativeApp() || (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')
  );
}

export async function vibrate(kind: HapticKind): Promise<void> {
  if (!isNativeApp()) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(WEB_PATTERNS[kind]);
      } catch {
        // Some browsers throw before the first tap: vibration is a nicety, never an error.
      }
    }
    return;
  }
  const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
  switch (kind) {
    case 'light':
      return Haptics.impact({ style: ImpactStyle.Light });
    case 'medium':
      return Haptics.impact({ style: ImpactStyle.Medium });
    case 'warning':
      return Haptics.notification({ type: NotificationType.Warning });
    case 'success':
      return Haptics.notification({ type: NotificationType.Success });
    case 'error':
      return Haptics.notification({ type: NotificationType.Error });
  }
}
