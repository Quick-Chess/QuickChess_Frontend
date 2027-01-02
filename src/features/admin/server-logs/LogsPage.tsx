/**
 * /admin/logs (#153): the server's saved logs (GET /admin/logs/summary and GET /admin/logs).
 *
 * - **Filters** in one row above everything they scope, kept in the address (logFilters.ts):
 *   the range, the level, the service, and a search through any text in an entry.
 * - **Numbers** against the previous period of the same length; **charts** of the entries and
 *   the response time over the range, each with a table view.
 * - **Errors and warnings**, **endpoints** and **services**: a service filters the page; a
 *   problem searches for its message.
 * - **The entries**, newest first, with their details, "Show this request / player / game", and
 *   "Load older" (LogList.tsx).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import {
  adminApi,
  adminKeys,
  LOG_LEVELS,
  LOG_RANGES,
  useAdminAccessCheck,
  type LogFilters,
  type LogSummary,
} from '../../../entities/admin/index.ts';
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import {
  changeAgainst,
  formatCount,
  formatMs,
  formatPercent,
  formatStep,
} from '../../../shared/charts/format.ts';
import { SERIES } from '../../../shared/charts/palette.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { StatCard } from '../../../shared/charts/StatCard.tsx';
import { TimeSeriesChart } from '../../../shared/charts/TimeSeriesChart.tsx';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Input, PageHeader, Spinner } from '../../../shared/ui/index.ts';
import { LevelLabel } from '../ui/LevelLabel.tsx';
import { LogList } from './LogList.tsx';
import { LEVEL_NAMES, MAX_SEARCH, RANGE_NAMES, useLogFilters } from './logFilters.ts';

const SELECT_CLASS =
  'rounded-control border border-line-strong bg-panel px-3 py-1.5 text-sm pointer-coarse:min-h-11';

export function LogsPage() {
  const { filters, change } = useLogFilters();
  const summary = useQuery({
    queryKey: adminKeys.logSummary(filters),
    queryFn: () => adminApi.logSummary(filters),
    // A new filter is loading: keep the old numbers, faded.
    placeholderData: keepPreviousData,
  });
  useAdminAccessCheck(summary.error);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Logs"
        description="What the server wrote: requests, errors and warnings, by service."
        actions={
          <Button size="sm" onClick={() => void summary.refetch()} disabled={summary.isFetching}>
            Refresh
          </Button>
        }
      />
      <FilterBar filters={filters} services={summary.data?.services} onChange={change} />

      {summary.isError && !summary.data && (
        <Alert tone="error">Couldn't load the numbers: {toUserMessage(summary.error)}</Alert>
      )}
      {summary.data ? (
        <div className={summary.isPlaceholderData ? 'space-y-6 opacity-60' : 'space-y-6'}>
          <Totals summary={summary.data} filters={filters} />
          <Charts summary={summary.data} />
          <Tables summary={summary.data} filters={filters} onChange={change} />
        </div>
      ) : (
        !summary.isError && <Spinner label="Loading the numbers…" />
      )}

      <LogList filters={filters} onChange={change} />
    </section>
  );
}

function FilterBar({
  filters,
  services = [],
  onChange,
}: {
  filters: LogFilters;
  services?: LogSummary['services'];
  onChange: (patch: Partial<LogFilters>) => void;
}) {
  const levelId = useId();
  const serviceId = useId();
  const searchId = useId();
  // The search box is sent on Enter or Search, not on every key.
  const [search, setSearch] = useState(filters.search ?? '');
  const [shownSearch, setShownSearch] = useState(filters.search);
  if (shownSearch !== filters.search) {
    // The address changed (Back, a "Show this request" link): the box follows it.
    setShownSearch(filters.search);
    setSearch(filters.search ?? '');
  }
  // A selected service with no entries in this range still shows in the list.
  const serviceNames = services.map((s) => s.service);
  if (filters.service && !serviceNames.includes(filters.service))
    serviceNames.push(filters.service);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    onChange({ search: search.trim() || undefined });
  }

  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
      <div role="group" aria-label="Time range" className="flex gap-1">
        {LOG_RANGES.map((range) => (
          <Button
            key={range}
            variant="option"
            size="sm"
            aria-pressed={filters.range === range}
            onClick={() => onChange({ range })}
          >
            {RANGE_NAMES[range]}
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={levelId} className="text-ink-muted">
          Level
        </label>
        <select
          id={levelId}
          value={filters.level ?? ''}
          onChange={(event) =>
            onChange({ level: (event.target.value || undefined) as LogFilters['level'] })
          }
          className={SELECT_CLASS}
        >
          <option value="">All levels</option>
          {LOG_LEVELS.map((level) => (
            <option key={level} value={level}>
              {LEVEL_NAMES[level]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={serviceId} className="text-ink-muted">
          Service
        </label>
        <select
          id={serviceId}
          value={filters.service ?? ''}
          onChange={(event) => onChange({ service: event.target.value || undefined })}
          className={SELECT_CLASS}
        >
          <option value="">All services</option>
          {serviceNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <form role="search" onSubmit={onSearch} className="flex min-w-64 flex-1 items-center gap-2">
        <label htmlFor={searchId} className="sr-only">
          Search the logs
        </label>
        <Input
          id={searchId}
          type="search"
          value={search}
          maxLength={MAX_SEARCH}
          placeholder="Username, request id, game id, text…"
          onChange={(event) => setSearch(event.target.value)}
          className="py-1.5 text-sm"
        />
        <Button type="submit" size="sm">
          Search
        </Button>
        {filters.search && (
          <Button variant="ghost" size="sm" onClick={() => onChange({ search: undefined })}>
            Clear
          </Button>
        )}
      </form>
    </div>
  );
}

function Totals({ summary, filters }: { summary: LogSummary; filters: LogFilters }) {
  const { totals, previousTotals: before } = summary;
  const period = RANGE_NAMES[filters.range];
  const vs = (now: number, then: number) => changeAgainst(now, then, period);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <StatCard
        label="Entries"
        value={formatCount(totals.entries)}
        change={vs(totals.entries, before.entries)}
      />
      <StatCard
        label="Errors"
        value={formatCount(totals.errors)}
        change={vs(totals.errors, before.errors)}
        upIsBad
      />
      <StatCard
        label="Warnings"
        value={formatCount(totals.warnings)}
        change={vs(totals.warnings, before.warnings)}
        upIsBad
      />
      <StatCard
        label="Requests"
        value={formatCount(totals.requests)}
        change={vs(totals.requests, before.requests)}
      />
      <StatCard
        label="Response time (p95)"
        value={formatMs(totals.p95)}
        change={totals.p95 !== null && before.p95 !== null ? vs(totals.p95, before.p95) : undefined}
        upIsBad
      />
      <StatCard
        label="Players"
        value={formatCount(totals.players)}
        detail="Signed in, in these entries"
        change={vs(totals.players, before.players)}
      />
    </div>
  );
}

function Charts({ summary }: { summary: LogSummary }) {
  const step = summary.bucketSeconds;
  const points = summary.timeline.map((b) => ({
    t: Date.parse(b.time),
    info: b.info,
    warn: b.warn,
    error: b.error,
    p50: b.p50,
    p95: b.p95,
  }));
  const at = (t: number) => formatStep(t, step, true);
  const errors = summary.totals.errors;
  const slowest = Math.max(0, ...points.map((p) => p.p95 ?? 0));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Log entries over time"
        summary={`${formatCount(summary.totals.entries)} entries, ${formatCount(errors)} ${
          errors === 1 ? 'error' : 'errors'
        }.`}
        table={{
          columns: ['Time', 'Info', 'Warnings', 'Errors'],
          rows: points.map((p) => [at(p.t), p.info, p.warn, p.error]),
        }}
      >
        <TimeSeriesChart
          label="Log entries over time, by level"
          data={points}
          stepSeconds={step}
          series={[
            { key: 'info', label: 'Info', color: SERIES[0] },
            { key: 'warn', label: 'Warnings', color: SERIES[1] },
            { key: 'error', label: 'Errors', color: SERIES[2] },
          ]}
        />
      </ChartCard>
      <ChartCard
        title="Response time"
        summary={
          summary.totals.p95 === null
            ? 'No requests in this range.'
            : `95% of requests answered within ${formatMs(summary.totals.p95)}; the slowest step ${formatMs(slowest)}.`
        }
        table={{
          columns: ['Time', 'Median', '95%'],
          rows: points.map((p) => [at(p.t), formatMs(p.p50), formatMs(p.p95)]),
        }}
      >
        <TimeSeriesChart
          label="Response time over time: median and 95th percentile"
          data={points}
          stepSeconds={step}
          format={formatMs}
          series={[
            { key: 'p50', label: 'Median', color: SERIES[0] },
            { key: 'p95', label: '95% of requests', color: SERIES[1] },
          ]}
        />
      </ChartCard>
    </div>
  );
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

function Tables({
  summary,
  filters,
  onChange,
}: {
  summary: LogSummary;
  filters: LogFilters;
  onChange: (patch: Partial<LogFilters>) => void;
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Section title="Errors and warnings">
        {summary.problems.length === 0 ? (
          <p className="text-sm text-ink-subtle">No errors or warnings in this range.</p>
        ) : (
          <Table columns={['Problem', 'Times', 'Last seen', '']}>
            {summary.problems.map((p) => (
              <tr key={`${p.level}|${p.service}|${p.message}|${p.code ?? ''}`}>
                <td className="px-3 py-1.5">
                  <LevelLabel level={p.level} />{' '}
                  <span className="text-ink-subtle">{p.service}</span>
                  <div className="break-words">{p.message}</div>
                  {p.code && <div className="text-xs text-ink-subtle">{p.code}</div>}
                </td>
                <td className="px-3 py-1.5 tabular-nums">{formatCount(p.total)}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">
                  {timeFormat.format(Date.parse(p.lastTime))}
                </td>
                <td className="px-3 py-1.5">
                  <Button
                    variant="link"
                    onClick={() =>
                      onChange({
                        search: p.message.slice(0, MAX_SEARCH),
                        level: p.level === 'warn' ? 'warn' : 'error',
                        service: p.service,
                      })
                    }
                    aria-label={`Show the entries: ${p.message}`}
                  >
                    Show
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section title="Endpoints">
        {summary.endpoints.length === 0 ? (
          <p className="text-sm text-ink-subtle">No requests in this range.</p>
        ) : (
          <Table columns={['Endpoint', 'Requests', 'Failed', '95% within']}>
            {summary.endpoints.map((e) => (
              <tr key={`${e.method} ${e.endpoint}`}>
                <td className="px-3 py-1.5 break-all">
                  <span className="font-semibold">{e.method}</span> {e.endpoint}
                </td>
                <td className="px-3 py-1.5 tabular-nums">{formatCount(e.total)}</td>
                <td className="px-3 py-1.5 tabular-nums">
                  {formatCount(e.failed)}
                  {e.failed > 0 && (
                    <span className="text-ink-subtle">
                      {` (${formatPercent(e.failed / e.total)})`}
                    </span>
                  )}
                </td>
                <td className="px-3 py-1.5 tabular-nums">{formatMs(e.p95)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section title="Services">
        {summary.services.length === 0 ? (
          <p className="text-sm text-ink-subtle">No entries in this range.</p>
        ) : (
          <Table columns={['Service', 'Entries', 'Warnings', 'Errors']}>
            {summary.services.map((s) => (
              <tr key={s.service}>
                <td className="px-3 py-1.5">
                  <Button
                    variant="link"
                    aria-pressed={filters.service === s.service}
                    onClick={() =>
                      onChange({ service: filters.service === s.service ? undefined : s.service })
                    }
                  >
                    {s.service}
                  </Button>
                </td>
                <td className="px-3 py-1.5 tabular-nums">{formatCount(s.total)}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatCount(s.warnings)}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatCount(s.errors)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}

function Table({ columns, children }: { columns: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full text-left text-sm">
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
