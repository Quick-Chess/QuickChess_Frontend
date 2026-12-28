/** The UI kit: each component's states, roles and keyboard behaviour. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { cx } from './cx.ts';
import {
  Alert,
  AlertDialog,
  Badge,
  Button,
  buttonClassName,
  Card,
  Dialog,
  Field,
  PageHeader,
  Spinner,
  Switch,
} from './index.ts';

describe('cx', () => {
  it('later classes of the same kind win, other kinds stay', () => {
    expect(cx('px-3 py-1', 'px-2')).toBe('py-1 px-2');
    expect(cx('bg-panel', false, 'bg-accent')).toBe('bg-accent');
    // Size and colour are different kinds: both stay.
    expect(cx('text-sm text-ink', 'text-base')).toBe('text-ink text-base');
    expect(cx('rounded-control', 'rounded-card')).toBe('rounded-card');
    expect(cx('p-card', 'p-dialog')).toBe('p-dialog');
  });
});

describe('Button', () => {
  it('is a plain button by default (not a form submit) and runs onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('busy: disabled, aria-busy, and clicks do nothing', async () => {
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Saving…
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Saving…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('variants and sizes give different looks; a className adjusts them', () => {
    expect(buttonClassName({ variant: 'primary' })).toContain('bg-accent');
    expect(buttonClassName({ variant: 'danger' })).toContain('bg-danger');
    expect(buttonClassName({ size: 'sm' })).toContain('py-1');
    expect(buttonClassName({ size: 'sm', className: 'px-2' })).not.toContain('px-3');
  });

  it('option: the chosen one is pressed', () => {
    render(
      <>
        <Button variant="option" aria-pressed>
          White
        </Button>
        <Button variant="option" aria-pressed={false}>
          Black
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'White', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Black', pressed: false })).toBeInTheDocument();
  });
});

describe('Alert', () => {
  it('errors, danger and warnings are announced at once; others politely', () => {
    const { rerender } = render(<Alert tone="error">Wrong password</Alert>);
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong password');
    rerender(<Alert tone="neutral">Saved</Alert>);
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    rerender(
      <Alert tone="neutral" announce="urgent">
        This game was closed.
      </Alert>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('This game was closed.');
  });

  it('announce={false}: shown, not announced', () => {
    render(<Alert announce={false}>Your move.</Alert>);
    expect(screen.getByText('Your move.')).not.toHaveAttribute('role');
  });

  it('nothing to say → nothing rendered', () => {
    const { container } = render(<Alert tone="error">{undefined}</Alert>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Field', () => {
  it('the label names the input; an error marks it invalid and describes it', () => {
    render(<Field label="Email" error="Enter a valid email" />);
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email');
  });

  it('without an error: valid, no description; a given id is kept', () => {
    render(<Field id="gameId" label="Game ID" />);
    const input = screen.getByRole('textbox', { name: 'Game ID' });
    expect(input).toHaveAttribute('id', 'gameId');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});

describe('Card, Badge, Spinner, PageHeader', () => {
  it('Card: the title is a heading; `as` picks the element', () => {
    render(
      <Card as="form" title="Join a game" aria-label="join">
        <p>Body</p>
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'Join a game', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'join' })).toBeInTheDocument();
  });

  it('Badge shows its text; Spinner is decorative unless labelled', () => {
    const { container } = render(
      <>
        <Badge tone="success">Won</Badge>
        <Spinner />
      </>,
    );
    expect(screen.getByText('Won')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('Spinner with a label is a status', () => {
    render(<Spinner label="Loading games…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading games…');
  });

  it('PageHeader: one h1, its description and actions', () => {
    render(
      <PageHeader title="Lobby" description="Playing as alice." actions={<Button>New</Button>} />,
    );
    expect(screen.getByRole('heading', { name: 'Lobby', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Playing as alice.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument();
  });
});

function DialogHarness(props: { onConfirm?: () => void; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Resign</Button>
      <AlertDialog
        open={open}
        title="Resign this game?"
        description="Your opponent wins."
        cancelLabel="No"
        confirmLabel="Yes, resign"
        busy={props.busy}
        onClose={() => setOpen(false)}
        onConfirm={() => {
          props.onConfirm?.();
          setOpen(false);
        }}
      />
    </>
  );
}

describe('Switch', () => {
  function Controlled() {
    const [on, setOn] = useState(true);
    return (
      <Switch checked={on} onChange={setOn}>
        Sound
      </Switch>
    );
  }

  it('role switch named by its label; a click and the keyboard flip aria-checked', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const toggle = screen.getByRole('switch', { name: 'Sound' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    toggle.focus();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('disabled: nothing changes', async () => {
    const onChange = vi.fn();
    render(
      <Switch checked={false} onChange={onChange} disabled>
        Sound
      </Switch>,
    );
    await userEvent.click(screen.getByRole('switch', { name: 'Sound' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Dialog / AlertDialog', () => {
  it('closed → nothing; open → a modal alertdialog named by its title and description', async () => {
    render(<DialogHarness />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Resign' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Resign this game?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Your opponent wins.');
  });

  it('focus starts on the safe choice; Tab and Shift+Tab stay inside', async () => {
    render(<DialogHarness />);
    await userEvent.click(screen.getByRole('button', { name: 'Resign' }));
    const no = screen.getByRole('button', { name: 'No' });
    const yes = screen.getByRole('button', { name: 'Yes, resign' });

    expect(no).toHaveFocus();
    await userEvent.tab();
    expect(yes).toHaveFocus();
    await userEvent.tab(); // wraps around: never reaches the page behind
    expect(no).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(yes).toHaveFocus();
  });

  it('Escape closes it and focus goes back to the button that opened it', async () => {
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Resign' });
    await userEvent.click(opener);

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('confirm runs the action', async () => {
    const onConfirm = vi.fn();
    render(<DialogHarness onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Resign' }));

    await userEvent.click(screen.getByRole('button', { name: 'Yes, resign' }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('busy: both buttons disabled and Escape does nothing', async () => {
    const onClose = vi.fn();
    render(
      <AlertDialog
        open
        busy
        busyLabel="Cancelling…"
        title="Leave?"
        cancelLabel="Stay"
        confirmLabel="Leave"
        onClose={onClose}
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Stay' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a plain Dialog without controls focuses itself', () => {
    render(
      <Dialog open title="Note" onClose={() => {}}>
        <p>Just text</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Note' })).toHaveFocus();
  });
});
