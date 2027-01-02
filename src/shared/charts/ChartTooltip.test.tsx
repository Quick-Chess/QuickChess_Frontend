/** The chart tooltip (#117): every series at the hovered time, value first, a dash when missing. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChartTooltip } from './TimeSeriesChart.tsx';

const series = [
  { key: 'games', label: 'Games', color: '#d97706' },
  { key: 'signups', label: 'Sign-ups', color: '#338ced' },
];
const at = Date.parse('2026-12-21T09:00:00Z');

describe('ChartTooltip', () => {
  it('shows the time and each series’ value with its name', () => {
    render(
      <ChartTooltip
        active
        label={at}
        payload={[
          { dataKey: 'games', value: 1284 },
          { dataKey: 'signups', value: 3 },
        ]}
        series={series}
        stepSeconds={3600}
        format={(v) => v.toLocaleString('en')}
      />,
    );
    expect(screen.getByText('1,284')).toBeInTheDocument();
    expect(screen.getByText('Games')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Sign-ups')).toBeInTheDocument();
  });

  it('a series with no value at that time shows a dash', () => {
    render(
      <ChartTooltip
        active
        label={at}
        payload={[{ dataKey: 'games', value: 2 }]}
        series={series}
        stepSeconds={3600}
        format={String}
      />,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('nothing when not hovering, or with nothing to show', () => {
    const { container, rerender } = render(
      <ChartTooltip
        active={false}
        label={at}
        payload={[{ dataKey: 'games', value: 1 }]}
        series={series}
        stepSeconds={3600}
        format={String}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <ChartTooltip
        active
        label={at}
        payload={[]}
        series={series}
        stepSeconds={3600}
        format={String}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
