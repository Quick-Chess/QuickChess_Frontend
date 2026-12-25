/**
 * What the player hears and feels in a game (GitHub issue #73): one call per game event, so game
 * code never touches a platform API. Each event plays its sound (sounds.ts, unless Sound is off)
 * and vibrates (shared/native/haptics.ts, unless Vibration is off or the device can't).
 *
 *   move       a move was played (yours or the opponent's)   light tap
 *   capture    a capture                                      medium tap
 *   check      a check                                        warning pattern
 *   start      the opponent joined                            medium tap
 *   end        the game is over                               success (win) / error (loss) / warning (draw)
 *   refused    an illegal or refused move                     error buzz (no sound)
 *   attention  something needs a look (opponent left)        warning pattern
 *
 * Sound in the Android app and the Home Screen app: the same Web Audio sounds, unlocked by the
 * first tap (sounds.ts). Android plays them on the media volume, so a phone on silent with its
 * media volume down stays quiet; the system decides, not the app.
 */
import { canVibrate, vibrate, type HapticKind } from '../native/haptics.ts';
import { deviceSetting } from './deviceSetting.ts';
import { playSound, type SoundKind } from './sounds.ts';

/** Vibration on/off, stored on this device ("quickchess.vibration"); on by default. */
export const vibrationSetting = deviceSetting('quickchess.vibration', true);

export type GameResult = 'win' | 'loss' | 'draw';

function emit(sound: SoundKind | undefined, haptic: HapticKind) {
  if (sound) playSound(sound);
  if (vibrationSetting.get() && canVibrate()) void vibrate(haptic).catch(() => undefined);
}

export const feedback = {
  move: () => emit('move', 'light'),
  capture: () => emit('capture', 'medium'),
  check: () => emit('check', 'warning'),
  start: () => emit('start', 'medium'),
  end: (result: GameResult) =>
    emit(
      result === 'win' ? 'win' : result === 'loss' ? 'lose' : 'draw',
      result === 'win' ? 'success' : result === 'loss' ? 'error' : 'warning',
    ),
  refused: () => emit(undefined, 'error'),
  attention: () => emit('check', 'warning'),
};

export { canVibrate };
