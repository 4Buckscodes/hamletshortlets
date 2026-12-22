import type { ReactNode } from 'react';
import { cx } from './cx';

export function StayGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('hm-stay-grid', className)}>{children}</div>;
}
