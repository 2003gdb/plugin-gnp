'use client';

import { useEffect, useRef, useState } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import { searchCities } from '@/lib/onboarding/mexico-cities';

const LIST_ID = 'city-options';
const MIN_CUSTOM = 2;

interface CityPickerProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  /** The agent chose a city: one tap, or Enter on the highlighted one. */
  onPick: (city: string) => void;
}

interface Option {
  city: string;
  label: string;
}

/** Matching cities, plus what the agent typed when it is not one of them. */
function optionsFor(value: string): Option[] {
  const typed = value.trim();
  const cities = searchCities(typed);
  const options = cities.map((city) => ({ city, label: city }));
  const isListed = cities.some((city) => city.toLowerCase() === typed.toLowerCase());
  if (typed.length < MIN_CUSTOM || isListed) return options;
  return [...options, { city: typed, label: `Usar "${typed}"` }];
}

/** Where the highlight goes with an arrow key; from nothing highlighted, to the first or the last. */
function nextIndex(key: string, active: number | undefined, count: number): number | undefined {
  if (count === 0) return undefined;
  if (key === 'ArrowDown') return active === undefined ? 0 : (active + 1) % count;
  return active === undefined ? count - 1 : (active - 1 + count) % count;
}

/**
 * City field with a dropdown already open: the biggest cities before typing, the matches while
 * typing. One tap picks. Arrows move the highlight and Enter picks it.
 */
export function CityPicker({ value, disabled, onChange, onPick }: CityPickerProps): JSX.Element {
  // Nothing is highlighted until the agent types or uses the arrows: an untouched list is not an answer.
  const [active, setActive] = useState<number>();
  // Open from the start; a tap outside or Escape closes it, focusing or typing opens it again.
  const [open, setOpen] = useState(true);
  const box = useCloseOnOutsideTap(() => {
    setOpen(false);
  });
  const options = optionsFor(value);
  const activeOption = active === undefined ? undefined : options[active];
  const showList = open && options.length > 0;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(nextIndex(event.key, active, options.length));
    } else if (event.key === 'Enter' && activeOption !== undefined) {
      event.preventDefault();
      onPick(activeOption.city);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={box} className="relative">
      <label className="block space-y-2">
        <span className="text-base font-medium">Tu ciudad</span>
        <input
          name="city"
          role="combobox"
          aria-expanded={showList}
          aria-controls={LIST_ID}
          aria-autocomplete="list"
          aria-activedescendant={active === undefined ? undefined : `city-option-${String(active)}`}
          autoComplete="off"
          placeholder="Escribe o elige"
          value={value}
          disabled={disabled}
          className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-neutral-900"
          onChange={(event) => {
            setOpen(true);
            setActive(event.target.value.trim() === '' ? undefined : 0);
            onChange(event.target.value);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
      </label>
      {showList ? (
        <CityList
          options={options}
          active={active}
          onPick={(city) => {
            if (disabled) return;
            setOpen(false);
            onPick(city);
          }}
        />
      ) : null}
    </div>
  );
}

/** Calls `onClose` when a tap lands outside the element the returned ref is put on. */
function useCloseOnOutsideTap(onClose: () => void): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent): void {
      if (event.target instanceof Node && box.current?.contains(event.target) !== true) onClose();
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [onClose]);
  return box;
}

function CityList({
  options,
  active,
  onPick,
}: {
  options: Option[];
  active: number | undefined;
  onPick: (city: string) => void;
}): JSX.Element {
  return (
    <ul
      id={LIST_ID}
      role="listbox"
      aria-label="Ciudades"
      className="absolute inset-x-0 z-10 mt-1 overflow-hidden rounded-xl border border-neutral-300 bg-white py-1 shadow-lg"
    >
      {options.map((option, index) => (
        <CityOption
          key={option.label}
          id={`city-option-${String(index)}`}
          label={option.label}
          isActive={index === active}
          onPick={() => {
            onPick(option.city);
          }}
        />
      ))}
    </ul>
  );
}

function CityOption({
  id,
  label,
  isActive,
  onPick,
}: {
  id: string;
  label: string;
  isActive: boolean;
  onPick: () => void;
}): JSX.Element {
  const tone = isActive ? 'bg-neutral-100' : 'hover:bg-neutral-100';
  return (
    <li
      id={id}
      role="option"
      aria-selected={isActive}
      className={`cursor-pointer px-4 py-3 text-base ${tone}`}
      onClick={onPick}
    >
      {label}
    </li>
  );
}
