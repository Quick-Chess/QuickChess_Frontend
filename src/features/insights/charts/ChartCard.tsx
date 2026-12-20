/**
 * One chart in a card (#101): a title saying what it shows, a one-line text summary (what a
 * screen reader hears, and the takeaway for everyone), the chart, and a "Table" switch that
 * shows the same numbers as a table, so no value is only reachable by hovering.
 */
import { useId, useState, type ReactNode } from 'react';
import { Button, cx } from '../../../shared/ui/index.ts';

export interface TableData {
  columns: string[];
  rows: (string | number)[][];
}

export function ChartCard({
  title,
  summary,
  table,
  children,
  className,
  dimmed = false,
}: {
  title: string;
  summary: ReactNode;
  table?: TableData;
  children: ReactNode;
  className?: string;
  /** A newer answer is being fetched: keep the chart, a little faded (no flash). */
  dimmed?: boolean;
}) {
  const [showTable, setShowTable] = useState(false);
  const summaryId = useId();
  return (
    <section
      aria-labelledby={`${summaryId}-title`}
      aria-describedby={summaryId}
      className={cx(
        'min-w-0 rounded-card border border-line bg-sunken/40 p-4 transition-opacity',
        dimmed && 'opacity-60',
        className,
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`${summaryId}-title`} className="font-semibold">
            {title}
          </h3>
          <p id={summaryId} className="text-sm text-ink-subtle">
            {summary}
          </p>
        </div>
        {table && table.rows.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={showTable}
            onClick={() => setShowTable((shown) => !shown)}
            className="shrink-0"
          >
            {showTable ? 'Chart' : 'Table'}
          </Button>
        )}
      </div>
      {showTable && table ? <DataTable title={title} table={table} /> : children}
    </section>
  );
}

function DataTable({ title, table }: { title: string; table: TableData }) {
  return (
    <div className="max-h-72 overflow-auto rounded border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="sticky top-0 bg-panel text-ink-subtle">
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-1.5 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={cx('px-3 py-1', j > 0 && 'tabular-nums')}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
