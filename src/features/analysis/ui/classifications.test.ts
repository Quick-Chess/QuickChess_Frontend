/** Every classification's colour is readable where it is shown (WCAG AA, 4.5:1), and has a symbol and a word. */
import { describe, expect, it } from 'vitest';
import { CLASSIFICATIONS, CLASSIFICATION_ORDER } from './classifications.ts';

/** The panel (stone-800) and the page (stone-900). */
const BACKGROUNDS = { panel: '#292524', canvas: '#1c1917' };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('classification styles', () => {
  it.each(CLASSIFICATION_ORDER)('%s: at least 4.5:1 on the panel and the page', (name) => {
    for (const background of Object.values(BACKGROUNDS)) {
      expect(contrast(CLASSIFICATIONS[name].hex, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('never colour alone: each has its own symbol and a word', () => {
    const symbols = CLASSIFICATION_ORDER.map((name) => CLASSIFICATIONS[name].symbol);
    expect(new Set(symbols).size).toBe(symbols.length);
    for (const name of CLASSIFICATION_ORDER)
      expect(CLASSIFICATIONS[name].label).toMatch(/^[A-Z][a-z]+$/);
  });
});
