import { useEffect } from 'react';

/**
 * Sets the browser tab's title while the component is shown; back to "QuickChess" afterwards.
 *
 * On a page opened directly, Next.js renders the layout's own <title> (metadata in
 * src/app/layout.tsx) after this page has set its title, which put "QuickChess" back. So the
 * title is set again whenever something else changes the <title> element.
 */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = 'QuickChess';
    };
  }, [title]);
}
