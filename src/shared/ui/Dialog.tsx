/**
 * Modal dialogs.
 *
 * `Dialog`: a box over the page with a dimmed backdrop. While open:
 * - focus moves into it (to `initialFocusRef`, else the first control) and Tab / Shift+Tab stay
 *   inside it (a focus trap); it goes back to where it was when the dialog closes;
 * - Escape calls `onClose` (unless `busy`);
 * - screen readers get `role="dialog"` (or "alertdialog"), `aria-modal`, and the title and
 *   description as its name.
 *
 * `AlertDialog`: a question with a cancel and a confirm button ("Resign this game?"). Focus
 * starts on the safe choice (cancel), so pressing Enter by accident never confirms.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './Button.tsx';
import type { ButtonVariant } from './classes.ts';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DialogProps {
  open: boolean;
  title: ReactNode;
  /** One or two sentences under the title (also read out with the title). */
  description?: ReactNode;
  /** Escape (and any cancel button the content has). */
  onClose(): void;
  /** "alertdialog": a question that needs an answer (confirmations). */
  role?: 'dialog' | 'alertdialog';
  /** What gets focus when the dialog opens. Default: the first control. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** An action is running: Escape does nothing. */
  busy?: boolean;
  children?: ReactNode;
}

export function Dialog({
  open,
  title,
  description,
  onClose,
  role = 'dialog',
  initialFocusRef,
  busy = false,
  children,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Read by the effects below without re-running them on every render.
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const first = initialFocusRef?.current ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();
    return () => {
      // Back to the button that opened the dialog, if it is still on the page.
      if (before?.isConnected) before.focus();
    };
  }, [open, initialFocusRef]);

  if (!open) return null;

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (!busyRef.current) onCloseRef.current();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="w-full max-w-sm space-y-4 rounded-card border border-line bg-canvas p-dialog shadow-2xl outline-none"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="text-sm text-ink-muted">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

export interface AlertDialogProps extends Omit<DialogProps, 'role' | 'initialFocusRef'> {
  cancelLabel: string;
  confirmLabel: string;
  /** Shown on the confirm button while `busy` (e.g. "Cancelling…"). */
  busyLabel?: string;
  onConfirm(): void;
  confirmVariant?: ButtonVariant;
}

export function AlertDialog({
  cancelLabel,
  confirmLabel,
  busyLabel,
  onConfirm,
  confirmVariant = 'danger',
  busy = false,
  onClose,
  children,
  ...dialog
}: AlertDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      {...dialog}
      role="alertdialog"
      busy={busy}
      onClose={onClose}
      initialFocusRef={cancelRef}
    >
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <Button ref={cancelRef} size="sm" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={confirmVariant} size="sm" onClick={onConfirm} busy={busy}>
          {busy && busyLabel ? busyLabel : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
