/**
 * The Logs screen's filters (#153), kept in the address (?range=7d&level=error&service=http&q=…)
 * so a filtered view can be reloaded, bookmarked or sent to another admin. Values the backend
 * wouldn't accept are dropped, so a hand-edited address still opens.
 */
import { useSearchParams } from 'react-router';
import {
  LOG_LEVELS,
  LOG_RANGES,
  type LogFilters,
  type LogLevelFilter,
  type LogRange,
} from '../../../entities/admin/index.ts';

export const DEFAULT_RANGE: LogRange = '24h';
/** The backend's limits (admin.validators.ts). */
export const MAX_SEARCH = 200;
const MAX_SERVICE = 50;

export const RANGE_NAMES: Record<LogRange, string> = {
  '1h': '1 h',
  '24h': '24 h',
  '7d': '7 days',
  '30d': '30 days',
};

export const LEVEL_NAMES: Record<LogLevelFilter, string> = {
  info: 'Info',
  warn: 'Warnings',
  error: 'Errors',
};

export function parseLogFilters(params: URLSearchParams): LogFilters {
  const range = params.get('range');
  const level = params.get('level');
  const service = params.get('service')?.trim();
  const search = params.get('q')?.trim();
  return {
    range: LOG_RANGES.includes(range as LogRange) ? (range as LogRange) : DEFAULT_RANGE,
    ...(LOG_LEVELS.includes(level as LogLevelFilter) && { level: level as LogLevelFilter }),
    ...(service && service.length <= MAX_SERVICE && { service }),
    ...(search && { search: search.slice(0, MAX_SEARCH) }),
  };
}

/** The address's query for these filters; the defaults are left out. */
export function logFiltersToParams(filters: LogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.range !== DEFAULT_RANGE) params.set('range', filters.range);
  if (filters.level) params.set('level', filters.level);
  if (filters.service) params.set('service', filters.service);
  if (filters.search) params.set('q', filters.search);
  return params;
}

/** The filters from the address, and a way to change some of them (undefined clears one). */
export function useLogFilters() {
  const [params, setParams] = useSearchParams();
  const filters = parseLogFilters(params);
  function change(patch: Partial<LogFilters>) {
    const next = { ...filters, ...patch };
    // Each change is a step of its own in the history: Back undoes it.
    setParams(logFiltersToParams(next));
  }
  return { filters, change };
}
