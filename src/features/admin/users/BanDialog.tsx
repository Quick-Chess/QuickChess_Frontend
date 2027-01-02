/**
 * Ban a player (#153): a reason, which the player sees when they try to sign in, and a length
 * (1, 7 or 30 days, or until an admin lifts it). Banning also signs them out everywhere.
 */
import { useId, useState, type FormEvent } from 'react';
import type { BanRequest } from '../../../entities/admin/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Dialog, Field } from '../../../shared/ui/index.ts';

/** The backend's limit (admin.validators.ts). */
const MAX_REASON = 200;

const BAN_LENGTHS = [
  { days: 1, label: '1 day' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: undefined, label: 'Until lifted' },
] as const;

export function BanDialog({
  username,
  busy,
  error,
  onBan,
  onClose,
}: {
  username: string;
  busy: boolean;
  /** The last attempt's refusal, if any. */
  error: unknown;
  onBan: (request: BanRequest) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [length, setLength] = useState(1); // index into BAN_LENGTHS: 7 days
  const [missingReason, setMissingReason] = useState(false);
  const lengthName = useId();
  const serverReasonError = error instanceof ApiError ? error.fieldErrors.reason : undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setMissingReason(true);
      return;
    }
    const { days } = BAN_LENGTHS[length]!;
    onBan({ reason: trimmed, ...(days !== undefined && { days }) });
  }

  return (
    <Dialog
      open
      title={`Ban ${username}?`}
      description="They can't sign in until the ban ends, and are signed out everywhere now. An open game connection stays until it drops."
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field
          label="Reason (the player sees it)"
          value={reason}
          maxLength={MAX_REASON}
          required
          onChange={(event) => {
            setReason(event.target.value);
            setMissingReason(false);
          }}
          error={missingReason ? 'Give a reason: the player sees it' : serverReasonError}
        />
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium text-ink-muted">How long</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {BAN_LENGTHS.map((option, i) => (
              <label key={option.label} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={lengthName}
                  checked={length === i}
                  onChange={() => setLength(i)}
                  className="accent-amber-500"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        {Boolean(error) && !serverReasonError && <Alert tone="error">{toUserMessage(error)}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" size="sm" busy={busy}>
            {busy ? 'Banning…' : 'Ban'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
