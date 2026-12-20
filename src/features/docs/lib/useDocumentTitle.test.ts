import { renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useDocumentTitle } from './useDocumentTitle.ts';

afterEach(() => {
  document.head.innerHTML = '';
});

it('sets the title, keeps it when something else rewrites <title>, and resets it on unmount', async () => {
  document.head.innerHTML = '<title>QuickChess</title>';
  const { rerender, unmount } = renderHook(({ title }) => useDocumentTitle(title), {
    initialProps: { title: 'FAQ · QuickChess Docs' },
  });
  expect(document.title).toBe('FAQ · QuickChess Docs');

  // What Next.js does on a page opened directly: renders the layout's <title> again.
  document.querySelector('title')!.textContent = 'QuickChess';
  await Promise.resolve(); // MutationObserver callbacks run as a microtask
  expect(document.title).toBe('FAQ · QuickChess Docs');

  rerender({ title: 'Game rules · QuickChess Docs' });
  expect(document.title).toBe('Game rules · QuickChess Docs');

  unmount();
  expect(document.title).toBe('QuickChess');
  document.querySelector('title')!.textContent = 'Something else';
  await Promise.resolve();
  expect(document.title).toBe('Something else'); // no longer watching
});
