/**
 * Whether the signed-in account is an admin (GET /admin/session), for the header's Admin link
 * and the admin area (GitHub issue #153). Asked once per sign-in: the answer is kept until the
 * cache is cleared (sign-out) or an admin call is refused with 403 NOT_AN_ADMIN, which asks
 * again (useAdminAccessCheck).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError } from '../../../shared/api/index.ts';
import { adminApi, adminKeys } from './adminApi.ts';

export function useAdminSession({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: adminKeys.session(),
    queryFn: () => adminApi.session(),
    enabled,
    staleTime: Infinity,
    // 403 NOT_AN_ADMIN is an answer, not a failure: asking again won't change it.
    retry: false,
  });
}

/** 403 NOT_AN_ADMIN: this account isn't (or is no longer) an admin. */
export function isNotAnAdmin(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'NOT_AN_ADMIN';
}

/**
 * An admin call refused with 403 NOT_AN_ADMIN (the role was taken away while the page was
 * open): ask GET /admin/session again, so the admin area shows "This account isn't an admin".
 */
export function useAdminAccessCheck(...errors: unknown[]) {
  const queryClient = useQueryClient();
  const refused = errors.some(isNotAnAdmin);
  useEffect(() => {
    if (refused) void queryClient.invalidateQueries({ queryKey: adminKeys.session() });
  }, [refused, queryClient]);
}
