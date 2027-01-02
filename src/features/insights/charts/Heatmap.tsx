/**
 * Busiest hours (#101): games started per weekday and hour over the last 4 weeks, on the
 * viewer's clock. One hue, brighter = more games, cells with none recede. Each cell names its
 * day, hour and count on hover; the chart card's table lists the busiest hours (168 cells are
 * too many tab stops).
 */
import { formatCount } from '../format.ts';
import { hourName, WEEKDAYS } from './heat.ts';
import { HEAT_NONE, HEAT_STEPS } from '../../../shared/charts/palette.ts';

function colorFor(value: number, max: number): string {
  if (value === 0 || max === 0) return HEAT_NONE;
  const step = Math.min(HEAT_STEPS.length - 1, Math.floor((value / max) * HEAT_STEPS.length));
  return HEAT_STEPS[step]!;
}

export function Heatmap({ grid }: { grid: number[][] }) {
  const max = Math.max(...grid.flat());
  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[30rem] grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-0.5 text-[10px] text-ink-subtle"
        role="group"
        aria-label="Games started per weekday and hour"
      >
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span key={hour} className="text-center" aria-hidden>
            {hour % 3 === 0 ? hour : ''}
          </span>
        ))}
        {grid.map((row, day) => (
          <div key={WEEKDAYS[day]} className="contents">
            <span className="self-center">{WEEKDAYS[day]}</span>
            {row.map((value, hour) => (
              <span
                key={hour}
                role="img"
                title={`${WEEKDAYS[day]} ${hourName(hour)}: ${formatCount(value)} games`}
                aria-label={`${WEEKDAYS[day]} ${hourName(hour)}: ${formatCount(value)} games`}
                className="h-5 rounded-[3px] sm:h-6 hover:outline hover:outline-1 hover:outline-ink-subtle"
                style={{ background: colorFor(value, max) }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-ink-subtle" aria-hidden>
        Fewer
        {[HEAT_NONE, ...HEAT_STEPS].map((color) => (
          <span key={color} className="h-3 w-3 rounded-[3px]" style={{ background: color }} />
        ))}
        More
      </div>
    </div>
  );
}
