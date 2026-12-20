/** A bordered box on a darker background: forms, lobby panels, stats. */
import type { AllHTMLAttributes, ElementType, ReactNode } from 'react';
import { cardClassName } from './classes.ts';
import { cx } from './cx.ts';

export interface CardProps extends Omit<AllHTMLAttributes<HTMLElement>, 'title' | 'as'> {
  /** The element: a section, a form, … (default div). */
  as?: ElementType;
  /** A heading at the top (h2). */
  title?: ReactNode;
  children: ReactNode;
}

export function Card({ as: Element = 'div', title, className, children, ...rest }: CardProps) {
  return (
    <Element {...rest} className={cardClassName(cx('space-y-4 p-card', className))}>
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      {children}
    </Element>
  );
}
