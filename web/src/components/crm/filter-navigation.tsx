'use client';

import { createContext, useContext, type ComponentProps, type JSX } from 'react';

export interface Navigation {
  visit: (href: string, replace?: boolean) => void;
  warm: (href: string) => void;
}
export const FilterNavigation = createContext<Navigation | null>(null);

export function useFilterNavigation(): Navigation {
  const navigation = useContext(FilterNavigation);
  if (navigation === null) throw new Error('Missing client list navigation');
  return navigation;
}

/** Keep real links for sharing, opening a new tab and navigation before hydration. */
export function FilterLink({
  href,
  onClick,
  ...props
}: ComponentProps<'a'> & { href: string }): JSX.Element {
  const navigation = useFilterNavigation();
  return (
    <a
      {...props}
      href={href}
      onFocus={() => {
        navigation.warm(href);
      }}
      onPointerEnter={() => {
        navigation.warm(href);
      }}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        navigation.visit(href);
      }}
    />
  );
}
