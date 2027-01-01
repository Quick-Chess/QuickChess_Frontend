/** A small trend line for a headline card (#101): no axes, decoration beside the number. */
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { SERIES } from './palette.ts';

export function Sparkline({ values, color = SERIES[0] }: { values: number[]; color?: string }) {
  if (values.length < 2) return <div className="h-8" aria-hidden />;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="h-8" aria-hidden>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 120, height: 32 }}>
        {/* Decoration (the number beside it is the content): no keyboard focus inside. */}
        <AreaChart
          data={data}
          margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
          accessibilityLayer={false}
        >
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.1}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
