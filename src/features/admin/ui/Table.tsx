/**
 * A plain data table for the admin screens (#153, #175): header row, thin row lines, sideways
 * scroll on a narrow screen. An empty column name is read as "Actions".
 */
import type { ReactNode } from 'react';

export function Table({
  columns,
  caption,
  children,
}: {
  columns: string[];
  /** The table's name for screen readers (not shown). */
  caption?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-panel text-ink-subtle">
          <tr>
            {columns.map((column, i) => (
              <th key={i} scope="col" className="px-3 py-1.5 font-medium">
                {column || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
