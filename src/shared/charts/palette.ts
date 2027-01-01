/**
 * Chart colours (#101), validated against the card surface (#161311, stone-950/40 over
 * stone-900) with the dataviz palette checks: lightness band, chroma, colour-blind and
 * normal-vision separation for all pairs, 3:1 contrast. Slot order is fixed: a series keeps its
 * colour whatever else is shown. At most three categorical series on one chart.
 *
 * Text never uses these: labels stay in the ink tokens, a coloured mark beside them carries
 * the identity.
 */
export const SERIES = ['#d97706', '#338ced', '#00a888'] as const; // amber-600, blue, aqua

/** Reserved for status: never a series colour. Always shown with an icon and a label. */
export const STATUS_COLORS = {
  good: '#0aac23',
  warning: '#fbb315',
  critical: '#dc3c3d',
  unknown: '#78716c', // stone-500
} as const;

/** Busiest-hours heatmap: one hue, darker = fewer games; "none" recedes into the surface. */
export const HEAT_STEPS = ['#451a03', '#78350f', '#b45309', '#d97706', '#fbbf24'] as const;
export const HEAT_NONE = '#292524'; // stone-800

/** Chart chrome on the dark surface. */
export const CHROME = {
  grid: '#3a3330',
  axis: '#57534e',
  tick: '#a8a29e', // stone-400
  surface: '#161311',
} as const;
