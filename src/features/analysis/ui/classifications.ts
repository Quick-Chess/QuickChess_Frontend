/**
 * How each classification looks (GitHub issue #130): a symbol and a word, plus a colour. The
 * colour is never the only sign: the symbol and the word always go with it. Text colours are
 * the 300/400 steps, readable on the panel and canvas (contrast ≥ 4.5:1, checked in
 * classifications.test.ts).
 */
import type { Classification } from '../lib/review.ts';

export interface ClassificationStyle {
  label: string;
  symbol: string;
  /** Tailwind text colour. */
  text: string;
  /** The same colour as a hex value (the graph's markers; the contrast test). */
  hex: string;
}

export const CLASSIFICATIONS: Record<Classification, ClassificationStyle> = {
  book: { label: 'Book', symbol: '▤', text: 'text-stone-300', hex: '#d6d3d1' },
  best: { label: 'Best', symbol: '★', text: 'text-sky-300', hex: '#7dd3fc' },
  excellent: { label: 'Excellent', symbol: '!', text: 'text-emerald-300', hex: '#6ee7b7' },
  good: { label: 'Good', symbol: '✓', text: 'text-green-300', hex: '#86efac' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', text: 'text-yellow-300', hex: '#fde047' },
  mistake: { label: 'Mistake', symbol: '?', text: 'text-orange-300', hex: '#fdba74' },
  blunder: { label: 'Blunder', symbol: '??', text: 'text-red-300', hex: '#fca5a5' },
};

/** In the order shown in the legend. */
export const CLASSIFICATION_ORDER: Classification[] = [
  'book',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];
