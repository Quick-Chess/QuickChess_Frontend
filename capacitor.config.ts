import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app (GitHub issues #70, #71). The web build (`dist/`, a Next.js static export) is
 * bundled inside the APK: the app starts without the network and calls the API directly
 * (NEXT_PUBLIC_BACKEND_URL, set when building for the app). There is no `server.url`.
 *
 * The page runs on https://chess.quadtekk.in (hostname + androidScheme 'https'), the website's own
 * address, though every file still comes from the APK (GitHub issue #136). That makes the API
 * (chess-api.quadtekk.in) the same site, so the WebView sends its SameSite=Lax cookies like a
 * browser on the website: the app signs in with cookies, with no tokens. Consequences:
 *   - The app never fetches anything from chess.quadtekk.in itself: Capacitor answers every
 *     request to that address from the APK (links to it are simply in-app screens).
 *   - The hostname is native configuration: changing it needs a new APK (android/native-level).
 * Any address without a "." gets the root index.html, which React Router needs for /game/<id> and
 * the other screens (DECISIONS F29).
 *
 * The app's version goes to the server in the User-Agent, "… QuickChessAndroid/<versionName>"
 * (appendUserAgent; backend #145): for the minimum app version (426) and the Insights numbers.
 * VERSION_NAME is set by the Android workflows before `npm run android:sync`, the same value
 * Gradle builds into the APK; a local sync uses build.gradle's default, 0.0.1-dev.
 *
 * Try a build against a local backend: see docs/dev/android.md.
 *
 * Live updates (#77): LIVE_UPDATE_PUBLIC_KEY (a repository variable, read when the Android project
 * is synced in CI) is the public half of the bundle signing key; without it the app has no key and
 * the web code never asks for live updates (NEXT_PUBLIC_LIVE_UPDATES, same workflows).
 */
const liveUpdatePublicKey = process.env.LIVE_UPDATE_PUBLIC_KEY?.trim() || undefined;
const versionName = process.env.VERSION_NAME?.trim() || '0.0.1-dev';
// A build against a backend on your computer (docs/dev/android.md): the page on http://localhost,
// the API on http://localhost:3000 through `adb reverse`, the same site, so cookies work there too.
const localBackend = process.env.ANDROID_LOCAL_BACKEND === '1';

const config: CapacitorConfig = {
  appId: 'in.quadtekk.chess', // permanent once the first APK is installed (decided in #70)
  appName: 'QuickChess',
  webDir: 'dist',
  server: localBackend
    ? { androidScheme: 'http', hostname: 'localhost' }
    : { androidScheme: 'https', hostname: 'chess.quadtekk.in' },
  android: {
    // The page colour while the WebView starts (stone-900, the app's background).
    backgroundColor: '#1c1917',
    allowMixedContent: false,
    appendUserAgent: `QuickChessAndroid/${versionName}`,
    // WebView debugging (chrome://inspect) follows the build type: on in debug builds, off in
    // release builds (Capacitor's default, kept explicit by leaving the option unset).
  },
  plugins: {
    // Live updates of the web code (#77), driven by features/live-update: nothing automatic, no
    // Capgo cloud. Bundles must be signed with the private key matching publicKey; a bundle that
    // doesn't confirm a healthy start (notifyAppReady) within 10 s is rolled back.
    CapacitorUpdater: {
      autoUpdate: false,
      appReadyTimeout: 10_000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      // A new APK starts from its own bundled web code (its own copy is at least as new).
      resetWhenUpdate: true,
      // Bundles are ordered by build time, not by the native version (features/live-update).
      builtinMinimum: false,
      httpsOnly: true,
      // Nothing is reported to Capgo's servers.
      statsUrl: '',
      ...(liveUpdatePublicKey && { publicKey: liveUpdatePublicKey }),
    },
    // Edge-to-edge: the page draws under the system bars and pads with env(safe-area-inset-*).
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK', // light icons on the dark page
    },
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false, // hidden by the app once the first screen is ready
      launchFadeOutDuration: 200,
      backgroundColor: '#1c1917',
      showSpinner: false,
      androidScaleType: 'CENTER_INSIDE',
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
