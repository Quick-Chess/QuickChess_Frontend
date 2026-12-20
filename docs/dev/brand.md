# Brand assets: icon, launch screen, colours

Every icon and launch image comes from **one master**, `assets/brand/mark.svg`: a "Q" that is also a clock face, with a pawn inside. To change the icon, edit that file (or the colours) and run:

```bash
npm run brand
```

`scripts/make-brand-assets.mjs` (uses `sharp`) then rewrites:

| Where                                                          | What                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `public/favicon.svg`                                           | the browser tab icon (also the logo in the header)                                                  |
| `public/apple-touch-icon.png`                                  | iPhone Home Screen icon, 180 px, square (iOS rounds it)                                             |
| `public/icons/icon-{192,512}.png`                              | web app icons, rounded ("any")                                                                      |
| `public/icons/maskable-{192,512}.png`                          | web app icons, edge to edge ("maskable": the phone cuts its own shape)                              |
| `android/.../mipmap-*/ic_launcher{,_round}.png`                | Android launcher icons for old launchers (5 densities)                                              |
| `android/.../mipmap-*/ic_launcher_{foreground,monochrome}.png` | the adaptive icon's layers (108 dp, mark inside the 66 dp safe zone) and the Android 13 themed icon |
| `android/.../drawable*/splash.png`                             | launch images for Android 11 and older (portrait and landscape, 5 densities)                        |

Android 12 and newer draw the launch screen themselves from the adaptive icon's foreground on `ic_launcher_background` (`values/styles.xml`).

## Colours

From the UI kit's tokens (`src/index.css`):

| Colour     | Value     | Token            | Used for                                                                                       |
| ---------- | --------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| Background | `#1c1917` | `--color-canvas` | icon background, launch screen, `themeColor` (status bar), `capacitor.config.ts`, the manifest |
| Accent     | `#f59e0b` | `--color-accent` | the Q ring                                                                                     |
| Ink        | `#f5f5f4` | `--color-ink`    | the pawn                                                                                       |

Change a colour in the script, and the same value where the table says it's used.

## Rules for the mark

- It must stay within **382 px of the centre** of the 1024 px canvas (40 %): the safe circle of maskable web icons and Android adaptive icons. The script scales it further for the adaptive layers.
- Shapes only, no text or fonts (they don't render the same everywhere). The groups `ring` and `pawn` get their colours from the script.
- Check it at 48 px: the mdpi `ic_launcher.png` is the smallest.
