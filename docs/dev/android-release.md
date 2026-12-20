# Releasing the Android app

[← Android app](android.md)

How a signed release of the Android app is made (GitHub issue #75): the upload keystore, the
repository secrets, the release workflow, and what to do if the key is lost. Web-only changes
reach installed apps without a new APK: [live updates](#live-updates) (#77). Test builds (debug
APKs on every pull request) need none of this: see [android.md](android.md).

## How it works

- The workflow **Android release** (`.github/workflows/android-release.yml`) builds
  `assembleRelease` (R8 shrinking and obfuscation on), signs it with the **upload keystore**
  from the repository secrets, checks the signature, and publishes a GitHub Release:
  - tag `android-v<versionName>`, marked **latest**;
  - files `quickchess.apk` and `quickchess.apk.sha256`; the notes carry the version code and the
    SHA-256;
  - **only one signed release is kept**: after publishing, older `android-v*` releases and their
    tags are deleted. With the one debug pre-release (`android-debug-latest`, built from `main`)
    the Releases page holds exactly two Android entries.
- **Stable download link** (download page, #78):
  `https://github.com/Quick-Chess/QuickChess_Frontend/releases/latest/download/quickchess.apk`.
  Debug builds are pre-releases and never "latest", so they never take this link.
- **Versions:** `versionCode` = the workflow's run number (it only grows; Android installs an
  update only with a higher one). `versionName` = `<major>.<minor>` from `package.json`, then the
  run number, e.g. `1.0.57`. Raise `major.minor` in `package.json` for a big release; the last part
  is never typed by hand. The version is shown in the app's header.
- **When it runs:** by hand (Actions → **Android release** → **Run workflow**, branch `main`),
  and on every push to `main` that changes the native shell (`android/`, `capacitor.config.ts`,
  `package.json`). Web-only changes don't need a new APK: they reach installed apps as live
  updates (#77).
- **In-app updates (#76):** installed apps check this release at start and when they come back to
  the front (at most every 6 hours), or when the player taps the version at the top. A newer one is
  downloaded quietly, its SHA-256 checked against GitHub's `digest` of the asset, then the app shows
  **Update ready · Install now**, which opens Android's installer (the first time, Android asks to
  allow installs from QuickChess). The app reads the version from the release **title**
  ("QuickChess for Android <versionName>"): keep that format. "QuickChess Dev" does the same with
  the debug pre-release. When the backend answers 426 / closes a game with 4426
  (`MIN_ANDROID_VERSION`), the app shows a blocking **Update required** screen with the same steps.
- **Without the secrets** a run by hand fails and lists the missing ones; a push to `main` skips
  the release with a warning, so `main` stays green until the secrets exist.

## 1. Make the upload keystore (once, by a maintainer)

Never by CI, never committed. On your own computer, with a JDK installed (`keytool` comes with it):

```bash
keytool -genkeypair -v \
  -storetype PKCS12 -keystore quickchess-upload.p12 \
  -alias quickchess -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=QuickChess, O=Quadtekk"
```

Use a long random password (the same for the store and the key is fine with PKCS12).

**Back it up outside GitHub** right away: a password manager or an encrypted drive, with the
password next to it. Write down the certificate's SHA-256 fingerprint
(`keytool -list -v -keystore quickchess-upload.p12`) so a future release can be checked against it.

## 2. Add the repository secrets

GitHub → the repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret                      | Value                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | the keystore file as one base64 line: `base64 -w0 quickchess-upload.p12` (macOS: `base64 -i quickchess-upload.p12`) |
| `ANDROID_KEYSTORE_PASSWORD` | the store password                                                                                                  |
| `ANDROID_KEY_ALIAS`         | `quickchess` (the `-alias` above)                                                                                   |
| `ANDROID_KEY_PASSWORD`      | the key password                                                                                                    |

Optional repository **variable** `APP_BACKEND_URL`: the API the app talks to (default
`https://chess-api.quadtekk.in`).

The workflow passes them only as environment variables; nothing is printed, and the decoded
keystore is deleted from the runner at the end.

## 3. Release

1. Merge to `main`. If the native shell changed, the release starts by itself; otherwise
   Actions → **Android release** → **Run workflow** on `main`.
2. When it's green, open the release, install `quickchess.apk` on a phone that has the previous
   version: it must install **as an update** (same signature, higher version code).
3. If the release removes support for older apps (a breaking API change), raise the backend's
   `MIN_ANDROID_VERSION` to the new `versionName` **after** this release is out
   (backend `docs/production-checklist.md`). Older apps then show **Update required** and
   update in a few taps. Debug builds are numbered the same way (`<major>.<minor>.<run>-debug`),
   so the same minimum applies to them.

## If the keystore is lost

Android installs an update only if it's signed with the **same key**. With a new key:

- installed apps **can't update**: each player must uninstall (losing nothing important: the
  login comes back with their password) and install the new APK;
- the in-app update (#76) opens Android's installer, which refuses the APK ("conflicts with an
  existing package"); players must use the download link after uninstalling.

That's why step 1 says to back the key up. If the Play Store is used later (#79), Play App
Signing holds the real app key, and a lost upload key can be reset through Google support.

## Live updates

Most changes are web code only. Those reach installed apps (QuickChess and QuickChess Dev) without
a new APK (GitHub issue #77, `@capgo/capacitor-updater`, self-hosted, no Capgo account).

### How it works

- On every change on `main`, the workflow **Android live update**
  (`.github/workflows/android-live-update.yml`) builds the web app as the APK would, then zips,
  encrypts and **signs** it with the live update key (offline, nothing is sent to Capgo). It
  publishes the result as **the one** pre-release `android-live` (asset `bundle.zip`), replaced
  each time. Together with the two APK releases that makes three entries on the Releases page.
- The app checks `android-live` at start and when it comes back to the front, at most once an
  hour. It downloads a **newer** bundle (by commit time) in the background. The bundle is used
  from the **next start** of the app, after it was closed: never during a game, not even when
  switching apps.
- The plugin installs a bundle only if its signature matches the public key built into the app.
  A bundle that doesn't start properly (no `notifyAppReady` within 10 seconds) is **rolled back**
  to the previous code, and the app never tries that bundle again.
- A new APK always starts from its own bundled code (`resetWhenUpdate`).

### Native level: when web code needs a new APK

Live updates can't change the native side: plugins, permissions, `MainActivity`,
`AppUpdaterPlugin`. `android/native-level` holds one number, built into each APK and written
into each bundle:

- **Raise it by 1** in the same pull request whenever the web code starts to rely on a native
  change: a Capacitor plugin added or updated, a new permission or a new native method.
- Apps with a lower level skip that bundle and look for the **APK update** instead (#76). The
  release workflow builds that APK by itself, because the change touches `android/`.
- Apps from before live updates (1.0.4 and older) have level 0: they update through the APK first.

### Set up the key (once, by a maintainer)

Like the upload keystore, the key is made by hand, never by CI, never committed.

1. On your computer, in this repository, choose a folder **outside** it:

   ```bash
   node scripts/make-live-update-key.mjs ../quickchess-live-update-key
   ```

   It writes `live-update-private.pem` and `live-update-public.pem`.

2. **Back up the private key** outside GitHub (a password manager or an encrypted drive).

3. GitHub → the repository → **Settings → Secrets and variables → Actions**:

   | Where                  | Name                      | Value                                                      |
   | ---------------------- | ------------------------- | ---------------------------------------------------------- |
   | **Secrets** tab, new   | `LIVE_UPDATE_PRIVATE_KEY` | the whole of `live-update-private.pem`, BEGIN/END included |
   | **Variables** tab, new | `LIVE_UPDATE_PUBLIC_KEY`  | the whole of `live-update-public.pem`, BEGIN/END included  |

   The public key is not secret: it ships inside every app. It is a variable so the APK builds can
   read it.

4. **Release a new APK** (Actions → **Android release** → **Run workflow**) and let the Dev build
   on `main` run. Only APKs built after step 3 carry the public key and check for live updates.
   Install them once by hand or through the in-app update.

Without the key, live updates stay off. The workflow says so in a notice and stays green, and the
apps never check.

### If the private key is lost or leaked

Make a new pair (steps 1 to 3, `-f` is not needed: use a new folder) and release a new APK.
Apps with the old public key reject bundles signed with the new key, so they stay on their code
until they install the new APK (the in-app update offers it). A leaked key lets someone sign
code for the apps, but only through the `android-live` release on this repository. Replace the
key at once anyway.

## Shrinking (R8)

Release builds are minified and resources shrunk (`android/app/build.gradle`). Capacitor finds
plugins by reflection, so `android/app/proguard-rules.pro` keeps every `@CapacitorPlugin` class,
its `@PluginMethod`s and the WebView bridge. Every pull request that touches the app also builds
an **unsigned** release (workflow **Android app**), so a missing keep rule fails there, not during a
release. After adding a native plugin, install a release build and use the feature once.
