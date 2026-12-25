/** The computer opponents' faces (#127): every key has artwork; an unknown one the neutral face. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BotAvatar } from './BotAvatar.tsx';
import { BOT_AVATAR_KEYS, hasBotAvatar } from './botAvatarArt.tsx';

describe('BotAvatar', () => {
  it('has artwork for the 8 characters and Custom (backend #141)', () => {
    expect([...BOT_AVATAR_KEYS].sort()).toEqual(
      ['atlas', 'bramble', 'custom', 'ferris', 'juno', 'orion', 'pip', 'vera', 'zenith'].sort(),
    );
  });

  it.each(BOT_AVATAR_KEYS)('%s: drawn at any size from one vector (32, 64, 160 px)', (key) => {
    for (const size of [32, 64, 160]) {
      const { container, unmount } = render(<BotAvatar avatarKey={key} size={size} />);
      const svg = container.querySelector('svg')!;
      expect(svg).toHaveAttribute('data-avatar', key);
      expect(svg).toHaveAttribute('viewBox', '0 0 64 64');
      expect(svg).toHaveAttribute('width', String(size));
      unmount();
    }
  });

  it.each([['nova'], [null], [undefined], ['toString']])(
    'an unknown key (%s) → the neutral face',
    (key) => {
      const { container } = render(<BotAvatar avatarKey={key} />);
      expect(container.querySelector('svg')).toHaveAttribute('data-avatar', 'fallback');
      expect(hasBotAvatar(key)).toBe(false);
    },
  );

  it('with a label: an image with that name; without: hidden from screen readers', () => {
    const { container } = render(
      <>
        <BotAvatar avatarKey="pip" label="Computer" />
        <BotAvatar avatarKey="vera" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Computer' })).toHaveAttribute('data-avatar', 'pip');
    expect(container.querySelector('[data-avatar="vera"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('two faces on one page clip with their own ids', () => {
    const { container } = render(
      <>
        <BotAvatar avatarKey="pip" />
        <BotAvatar avatarKey="pip" />
      </>,
    );
    const ids = [...container.querySelectorAll('clipPath')].map((c) => c.id);
    expect(new Set(ids).size).toBe(2);
  });
});
