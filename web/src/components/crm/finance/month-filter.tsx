'use client';

import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import { isFinanceMonth } from '@/lib/crm/finance';

export function MonthFilter({ base, month }: { base: string; month: string }): JSX.Element {
  const router = useRouter();

  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Finanzas</h1>
      <label className="grid gap-1 text-sm font-medium">
        Mes
        <input
          key={month}
          type="month"
          name="mes"
          defaultValue={month}
          className="rounded-md border border-neutral-300 px-2 py-1.5"
          required
          onChange={({ currentTarget }) => {
            const selected = currentTarget.value;
            if (isFinanceMonth(selected)) {
              router.replace(`${base}/finanzas?mes=${selected}`, { scroll: false });
            }
          }}
        />
      </label>
    </header>
  );
}
