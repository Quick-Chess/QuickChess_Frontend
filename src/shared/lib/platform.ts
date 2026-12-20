/**
 * Where the app is running, decided in one place (GitHub issue #71). Features branch on these
 * helpers instead of checking Capacitor or the user agent themselves.
 *
 * - `isNativeApp`: inside the Android app (Capacitor), with the web build bundled in it.
 * - `isAndroid`: the Android app (only Android is built today).
 * - `isStandalonePwa`: the website installed to a Home Screen (iPhone or Android), opened from
 *   its icon: no browser bar around it.
 * - `isAndroidBrowser`: the website in a browser on an Android phone (where the app can be
 *   suggested).
 * - `isIosBrowser`: the website in a browser on an iPhone or iPad (where Add to Home Screen can be
 *   suggested); iPads reporting a Mac count too (a Mac with a touch screen).
 */
import { Capacitor } from '@capacitor/core';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function isAndroid(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function isStandalonePwa(): boolean {
  if (isNativeApp() || typeof window === 'undefined') return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function isAndroidBrowser(): boolean {
  return !isNativeApp() && /Android/i.test(navigator.userAgent);
}

export function isIosBrowser(): boolean {
  if (isNativeApp() || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
