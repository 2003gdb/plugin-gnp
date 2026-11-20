'use client';

import { useState } from 'react';
import type { JSX, KeyboardEvent } from 'react';
import { DESCRIPTION_MAX } from '@/lib/onboarding/profile';
import { RollingPlaceholder, useTick } from './rolling-placeholder';

// Ideas shown, one at a time, as the placeholder of the empty field.
const EXAMPLES = [
  'Te explico tu seguro en palabras claras, sin letra chiquita.',
  'Respondo rápido y te acompaño cuando más lo necesitas, en un siniestro.',
  'Comparo varias aseguradoras para darte la mejor opción para tu auto.',
  'Atención personal: siempre hablas conmigo, no con un call center.',
];

const INPUT =
  'w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-neutral-900';

/** The idea the agent is typing, once they have written at least its first word. */
function findSuggestion(value: string): string | undefined {
  if (value === '') return undefined;
  const typed = value.toLowerCase();
  return EXAMPLES.find((example) => {
    const space = example.indexOf(' ');
    const firstWord = space === -1 ? example.length : space;
    return (
      example.length > value.length &&
      value.length >= firstWord &&
      example.toLowerCase().startsWith(typed)
    );
  });
}

/** Profile screen: a few words for the agent's customers, with ideas to start from. */
export function DescriptionStep({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const tick = useTick(focused);
  const current = EXAMPLES[tick % EXAMPLES.length] ?? '';
  const suggestion = findSuggestion(value);

  // Tab takes the idea on screen: the rolling one when empty, the rest of the sentence when typing.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== 'Tab' || event.shiftKey) return;
    const accepted = value === '' ? current : suggestion;
    if (accepted === undefined) return;
    event.preventDefault();
    onChange(accepted);
  }

  // On a phone there is no Tab: tapping the empty field takes the idea on screen.
  function onFocus(): void {
    setFocused(true);
    if (value === '' && window.matchMedia('(pointer: coarse)').matches) onChange(current);
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <textarea
          name="description"
          aria-label="Cómo quieres que tus clientes te conozcan"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          value={value}
          aria-describedby="description-count"
          className={INPUT}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={() => {
            setFocused(false);
          }}
        />
        {value === '' ? <RollingPlaceholder texts={EXAMPLES} tick={tick} /> : null}
        {suggestion === undefined ? null : (
          <Ghost typed={value} rest={suggestion.slice(value.length)} />
        )}
      </div>
      <div className="flex items-center justify-between gap-3">
        {suggestion === undefined ? (
          <span />
        ) : (
          <AutocompleteButton
            onClick={() => {
              onChange(suggestion);
            }}
          />
        )}
        <span id="description-count" className="text-sm text-neutral-500">
          {value.length} de {DESCRIPTION_MAX}
        </span>
      </div>
    </div>
  );
}

function AutocompleteButton({ onClick }: { onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:border-neutral-900"
      onClick={onClick}
    >
      Autocompletar <kbd className="ml-1 hidden text-neutral-500 md:inline">Tab</kbd>
    </button>
  );
}

/** Rest of the sentence in placeholder gray, right after what the agent typed. */
function Ghost({ typed, rest }: { typed: string; rest: string }): JSX.Element {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden border border-transparent px-4 py-3 text-base break-words whitespace-pre-wrap"
    >
      <span className="invisible">{typed}</span>
      <span className="text-neutral-400">{rest}</span>
    </div>
  );
}
