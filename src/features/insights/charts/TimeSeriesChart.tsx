/**
 * Values over time (#101), Recharts: thin lines (2 px), a 10% wash under a single series,
 * hairline horizontal grid, one y-axis, a crosshair tooltip listing every series at that time
 * (value first, name second, a short line key). A legend from two series on.
 */
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCount, formatStep } from '../format.ts';
import { CHROME } from './palette.ts';

export interface Series {
  key: string;
  label: string;
  color: string;
}

export type Point = { t: number } & Record<string, number | null>;

export function TimeSeriesChart({
  data,
  series,
  stepSeconds,
  format = formatCount,
  height = 200,
  label,
}: {
  data: Point[];
  series: Series[];
  stepSeconds: number;
  format?: (value: number) => string;
  height?: number;
  /** The chart's accessible name. */
  label: string;
}) {
  const single = series.length === 1;
  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded border border-dashed border-line text-sm text-ink-subtle"
      >
        No data yet
      </div>
    );
  }
  return (
    <div>
      {!single && <Legend series={series} />}
      <div style={{ height }} role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height }}>
          <AreaChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHROME.grid} strokeWidth={1} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(t: number) => formatStep(t, stepSeconds)}
              tick={{ fill: CHROME.tick, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: CHROME.axis }}
              minTickGap={28}
            />
            <YAxis
              width={44}
              allowDecimals={false}
              tickFormatter={(v: number) => format(v)}
              tick={{ fill: CHROME.tick, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ stroke: CHROME.tick, strokeWidth: 1 }}
              content={(props) => (
                <ChartTooltip
                  {...props}
                  series={series}
                  stepSeconds={stepSeconds}
                  format={format}
                />
              )}
            />
            {series.map((s) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={s.color}
                fillOpacity={single ? 0.1 : 0}
                connectNulls={false}
                dot={false}
                activeDot={{ r: 4, stroke: CHROME.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-subtle">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-3 rounded" style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** What Recharts passes to a custom tooltip (only the parts used here). */
interface TooltipProps {
  active?: boolean;
  payload?: readonly { dataKey?: unknown; value?: unknown }[];
  label?: unknown;
}

/** Exported for its own tests (Recharts only renders it during a real pointer hover). */
export function ChartTooltip({
  active,
  payload,
  label,
  series,
  stepSeconds,
  format,
}: TooltipProps & {
  series: Series[];
  stepSeconds: number;
  format: (value: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line-strong bg-panel px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 text-ink-subtle">{formatStep(Number(label), stepSeconds, true)}</div>
      {series.map((s) => {
        const value = payload.find((p) => p.dataKey === s.key)?.value;
        return (
          <div key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="h-0.5 w-3 rounded" style={{ background: s.color }} />
            <span className="font-semibold text-ink tabular-nums">
              {typeof value === 'number' ? format(value) : '—'}
            </span>
            <span className="text-ink-subtle">{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}
