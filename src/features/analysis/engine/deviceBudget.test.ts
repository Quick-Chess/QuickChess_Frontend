/** How hard the engine may work (#129): weak devices and the battery. */
import { describe, expect, it } from 'vitest';
import { deviceBudget, NORMAL_BUDGET, shouldSaveBattery, WEAK_BUDGET } from './deviceBudget.ts';

describe('deviceBudget', () => {
  it.each([
    ['4 cores', { hardwareConcurrency: 4, deviceMemory: 8 }],
    ['2 GB of memory', { hardwareConcurrency: 8, deviceMemory: 2 }],
    ['an Android phone with 4 GB', { hardwareConcurrency: 8, deviceMemory: 4, android: true }],
  ])('weak (%s): shallower, shorter, one line', (_name, device) => {
    expect(deviceBudget(device)).toBe(WEAK_BUDGET);
    expect(WEAK_BUDGET.depth).toBeLessThan(NORMAL_BUDGET.depth);
    expect(WEAK_BUDGET.movetimeMs).toBeLessThan(NORMAL_BUDGET.movetimeMs);
    expect(WEAK_BUDGET.multiPv).toBe(1);
  });

  it.each([
    ['8 cores, 8 GB', { hardwareConcurrency: 8, deviceMemory: 8 }],
    ['a desktop with 4 GB (not Android)', { hardwareConcurrency: 8, deviceMemory: 4 }],
    ['Safari and Firefox: memory not reported', { hardwareConcurrency: 10 }],
    ['nothing reported', {}],
  ])('normal (%s)', (_name, device) => {
    expect(deviceBudget(device)).toBe(NORMAL_BUDGET);
  });
});

describe('shouldSaveBattery', () => {
  const battery = (charging: boolean, level: number) => async () => ({ charging, level });

  it('low and not charging: save', async () => {
    expect(await shouldSaveBattery(battery(false, 0.2))).toBe(true);
  });

  it.each([
    ['charging', battery(true, 0.05)],
    ['above 20 %', battery(false, 0.21)],
    ['no Battery API (Safari, Firefox)', undefined],
    [
      'the API fails',
      async () => {
        throw new Error('not allowed');
      },
    ],
  ])('%s: run', async (_name, getBattery) => {
    expect(await shouldSaveBattery(getBattery)).toBe(false);
  });
});
