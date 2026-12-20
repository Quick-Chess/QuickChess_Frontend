/** Native app adapters (Android, Capacitor). Each one is a no-op on the website. */
export {
  exitApp,
  getAppVersion,
  hideSplashScreen,
  onAppActiveChange,
  onBackButton,
  openExternal,
} from './app.ts';
export {
  closeOverlay,
  decideBack,
  EXIT_WINDOW_MS,
  START_PATHS,
  topOverlay,
  type BackAction,
  type BackState,
} from './backButton.ts';
