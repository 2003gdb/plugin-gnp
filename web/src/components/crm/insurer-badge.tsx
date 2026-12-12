// An insurer's logo, and its logo + name in a neutral box (owner, 2026-12-12: option A). The color
// lives only in the logo, so the box never competes with the Estado pills.
import Image from 'next/image';
import type { JSX } from 'react';
import { insurerBrand, insurerInitial } from '@/lib/crm/insurer-brand';

export function InsurerMark({ name, size = 14 }: { name: string; size?: number }): JSX.Element {
  const brand = insurerBrand(name);
  if (brand !== null) {
    return (
      <Image
        src={brand.logo}
        width={size}
        height={size}
        unoptimized
        alt=""
        className="shrink-0 rounded-[3px]"
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.62) }}
      className="grid shrink-0 place-items-center rounded-[3px] bg-neutral-200 leading-none font-semibold text-neutral-600"
    >
      {insurerInitial(name)}
    </span>
  );
}

export function InsurerTag({ name }: { name: string }): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 py-0.5 pr-1.5 pl-1 text-[12.5px] whitespace-nowrap text-neutral-700">
      <InsurerMark name={name} />
      {name}
    </span>
  );
}
