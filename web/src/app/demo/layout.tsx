import type { JSX } from 'react';
import { DemoSwitch } from '@/components/demo/demo-switch';

/** Both public demos share the switch on top; each page fills the space below it. */
export default function DemoLayout({ children }: LayoutProps<'/demo'>): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-6 px-5 py-6">
      <DemoSwitch />
      <main className="flex w-full flex-1 items-center justify-center">{children}</main>
    </div>
  );
}
