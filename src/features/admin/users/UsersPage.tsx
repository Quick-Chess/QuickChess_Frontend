/**
 * /admin/users (#153): the accounts, newest first (GET /admin/users), 20 a page; search by part
 * of a username. The search and the page are in the address (?q=…&page=2).
 *
 * Actions on a player (never on an admin, yourself included: the backend refuses with 403
 * TARGET_IS_ADMIN, so the buttons aren't offered):
 *   - **Ban**: a reason and a length (BanDialog); signs them out everywhere.
 *   - **Unban**.
 *   - **End sessions**: signs them out everywhere, without a ban; asks first.
 * Each result is said in a status line, and the list is asked for again.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import {
  ADMIN_ROLE,
  adminApi,
  adminKeys,
  USER_PAGE_SIZE,
  useAdminAccessCheck,
  type AdminUser,
  type BanRequest,
} from '../../../entities/admin/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import {
  Alert,
  AlertDialog,
  Badge,
  Button,
  Input,
  PageHeader,
  Spinner,
} from '../../../shared/ui/index.ts';
import { BanDialog } from './BanDialog.tsx';

/** The backend's limits (admin.validators.ts). */
const MAX_SEARCH = 100;
const MAX_PAGE = 10_000;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

type Pending =
  { kind: 'ban'; user: AdminUser } | { kind: 'end-sessions'; user: AdminUser } | undefined;

export function UsersPage({ me }: { me: string }) {
  const [params, setParams] = useSearchParams();
  const search = params.get('q')?.trim().slice(0, MAX_SEARCH) || undefined;
  const pageParam = Number(params.get('page'));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? Math.min(pageParam, MAX_PAGE) : 1;

  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: adminKeys.users({ search, page }),
    queryFn: () => adminApi.users({ search, page }),
    placeholderData: keepPreviousData,
  });

  const [pending, setPending] = useState<Pending>();
  const [done, setDone] = useState<string>();
  const afterChange = (message: string) => {
    setPending(undefined);
    setDone(message);
    void queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'users'] });
  };
  const ban = useMutation({
    mutationFn: ({ username, request }: { username: string; request: BanRequest }) =>
      adminApi.ban(username, request),
    onSuccess: (user) => afterChange(`${user.username} is banned ${banEnd(user)}.`),
  });
  const unban = useMutation({
    mutationFn: (username: string) => adminApi.unban(username),
    onSuccess: (user) => afterChange(`${user.username} is no longer banned.`),
  });
  const endSessions = useMutation({
    mutationFn: (username: string) => adminApi.endSessions(username),
    onSuccess: (_, username) => afterChange(`${username} is signed out everywhere.`),
  });
  useAdminAccessCheck(list.error, ban.error, unban.error, endSessions.error);

  function go(next: { search?: string; page?: number }) {
    const query = new URLSearchParams();
    if (next.search) query.set('q', next.search);
    if (next.page && next.page > 1) query.set('page', String(next.page));
    setParams(query);
  }

  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / USER_PAGE_SIZE)) : 1;

  return (
    <section className="space-y-6">
      <PageHeader
        title="Users"
        description="Every account, newest first. Ban a player, lift a ban, or sign them out."
      />
      <SearchBox value={search} onSearch={(next) => go({ search: next })} />

      <div aria-live="polite">{done && <Alert tone="accent">{done}</Alert>}</div>
      {(unban.error || endSessions.error) && (
        <Alert tone="error">{toUserMessage(unban.error ?? endSessions.error)}</Alert>
      )}

      {list.isPending ? (
        <Spinner label="Loading the accounts…" />
      ) : list.isError && !list.data ? (
        <Alert tone="error">Couldn't load the accounts: {toUserMessage(list.error)}</Alert>
      ) : list.data.users.length === 0 ? (
        <p className="text-ink-muted">
          {search ? `No username contains "${search}".` : 'No accounts yet.'}
        </p>
      ) : (
        <>
          <p className="text-sm text-ink-subtle">
            {list.data.total === 1 ? '1 account' : `${list.data.total} accounts`}
            {search && ` with "${search}" in the username`}
          </p>
          <div
            className={`overflow-x-auto rounded-card border border-line ${
              list.isPlaceholderData ? 'opacity-60' : ''
            }`}
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Accounts</caption>
              <thead className="bg-panel text-ink-subtle">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Username
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Email
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Joined
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.data.users.map((user) => (
                  <UserRow
                    key={user.username}
                    user={user}
                    me={me}
                    busy={
                      (unban.isPending && unban.variables === user.username) ||
                      (endSessions.isPending && endSessions.variables === user.username)
                    }
                    onBan={() => {
                      ban.reset();
                      setDone(undefined);
                      setPending({ kind: 'ban', user });
                    }}
                    onUnban={() => {
                      setDone(undefined);
                      unban.mutate(user.username);
                    }}
                    onEndSessions={() => {
                      endSessions.reset();
                      setDone(undefined);
                      setPending({ kind: 'end-sessions', user });
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <nav aria-label="Pages" className="flex flex-wrap items-center gap-3 text-sm">
              <Button size="sm" disabled={page <= 1} onClick={() => go({ search, page: page - 1 })}>
                Newer
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                disabled={page >= totalPages}
                onClick={() => go({ search, page: page + 1 })}
              >
                Older
              </Button>
            </nav>
          )}
        </>
      )}

      {pending?.kind === 'ban' && (
        <BanDialog
          username={pending.user.username}
          busy={ban.isPending}
          error={ban.error}
          onBan={(request) => ban.mutate({ username: pending.user.username, request })}
          onClose={() => setPending(undefined)}
        />
      )}
      {pending?.kind === 'end-sessions' && (
        <AlertDialog
          open
          title={`Sign ${pending.user.username} out everywhere?`}
          description="Every device they're signed in on is signed out. They can sign in again at once: this isn't a ban."
          cancelLabel="Cancel"
          confirmLabel="Sign out everywhere"
          busyLabel="Signing out…"
          busy={endSessions.isPending}
          onConfirm={() => endSessions.mutate(pending.user.username)}
          onClose={() => setPending(undefined)}
        >
          {endSessions.error ? (
            <Alert tone="error">{toUserMessage(endSessions.error)}</Alert>
          ) : null}
        </AlertDialog>
      )}
    </section>
  );
}

function SearchBox({
  value,
  onSearch,
}: {
  value?: string;
  onSearch: (search: string | undefined) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value ?? '');
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    // The address changed (Back): the box follows it.
    setShown(value);
    setText(value ?? '');
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch(text.trim() || undefined);
  }
  return (
    <form role="search" onSubmit={submit} className="flex max-w-md items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Search by username
      </label>
      <Input
        id={id}
        type="search"
        value={text}
        maxLength={MAX_SEARCH}
        placeholder="Part of a username"
        onChange={(event) => setText(event.target.value)}
        className="py-1.5 text-sm"
      />
      <Button type="submit" size="sm">
        Search
      </Button>
      {value && (
        <Button variant="ghost" size="sm" onClick={() => onSearch(undefined)}>
          Clear
        </Button>
      )}
    </form>
  );
}

function UserRow({
  user,
  me,
  busy,
  onBan,
  onUnban,
  onEndSessions,
}: {
  user: AdminUser;
  me: string;
  busy: boolean;
  onBan: () => void;
  onUnban: () => void;
  onEndSessions: () => void;
}) {
  const isAdmin = user.role === ADMIN_ROLE;
  return (
    <tr>
      <th scope="row" className="px-3 py-2 font-medium break-all">
        {user.username}
        {user.username === me && <span className="ml-1 text-ink-subtle">(you)</span>}
        {isAdmin && (
          <Badge tone="accent" className="ml-2">
            Admin
          </Badge>
        )}
      </th>
      <td className="px-3 py-2 break-all text-ink-muted">{user.email}</td>
      <td className="px-3 py-2 whitespace-nowrap">
        {dateFormat.format(Date.parse(user.createdAt))}
      </td>
      <td className="px-3 py-2">
        {user.banned ? (
          <>
            <Badge tone="danger">Banned</Badge>
            <div className="mt-1 text-xs text-ink-muted">
              {banEnd(user)}
              {user.banReason && <> · {user.banReason}</>}
            </div>
          </>
        ) : (
          <Badge tone="success">Active</Badge>
        )}
      </td>
      <td className="px-3 py-2">
        {isAdmin ? (
          <span className="text-xs text-ink-subtle">Admins can't be banned here</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {user.banned ? (
              <Button size="sm" onClick={onUnban} busy={busy} aria-label={`Unban ${user.username}`}>
                Unban
              </Button>
            ) : (
              <Button
                variant="danger"
                size="sm"
                onClick={onBan}
                disabled={busy}
                aria-label={`Ban ${user.username}`}
              >
                Ban
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onEndSessions}
              disabled={busy}
              aria-label={`Sign ${user.username} out everywhere`}
            >
              End sessions
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}

/** "until 30 Dec 2026, 10:00" or "until an admin lifts it". */
function banEnd(user: AdminUser): string {
  return user.banExpires
    ? `until ${dateTimeFormat.format(Date.parse(user.banExpires))}`
    : 'until an admin lifts it';
}
