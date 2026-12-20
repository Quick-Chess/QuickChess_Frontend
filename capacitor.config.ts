import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app (GitHub issues #70, #71). The web build (`dist/`, a Next.js static export) is
 * bundled inside the APK: the app starts without the network and calls the API directly
 * (NEXT_PUBLIC_BACKEND_URL, set when building for the app). There is no `server.url`.
 *
 * The page runs on https://localhost (androidScheme 'https'). Any address without a "." gets the
 * root index.html, which React Router needs for /game/<id> and the other screens (DECISIONS F29).
 *
 * Try a build against a local backend: see docs/dev/android.md.
 */
const config: CapacitorConfig = {
  appId: 'in.quadtekk.chess', // permanent once the first APK is installed (decided in #70)
  appName: 'QuickChess',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // The page colour while the WebView starts (stone-900, the app's background).
    backgroundColor: '#1c1917',
    allowMixedContent: false,
    // WebView debugging (chrome://inspect) follows the build type: on in debug builds, off in
    // release builds (Capacitor's default, kept explicit by leaving the option unset).
  },
  plugins: {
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
