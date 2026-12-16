import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useReturnTo } from './session.ts';

function ReturnToProbe() {
  return <div data-testid="target">{useReturnTo()}</div>;
}

describe('useReturnTo', () => {
  it('rejects a short game ID like /game/abc and falls back to /lobby', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/game/abc' } }]}>
        <ReturnToProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target')).toHaveTextContent('/lobby');
  });

  it('accepts a valid 8-character server-alphabet game ID', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/game/23456789' } }]}>
        <ReturnToProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target')).toHaveTextContent('/game/23456789');
  });
});
