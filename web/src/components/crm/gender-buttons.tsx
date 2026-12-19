import type { JSX, Ref } from 'react';
import type { Gender } from '@/lib/crm/gender/resolve';
import { CheckIcon, FemaleIcon, MaleIcon } from './icons';

const choices = [
  { value: 'femenino', label: 'Mujer', Icon: FemaleIcon },
  { value: 'masculino', label: 'Hombre', Icon: MaleIcon },
] as const;

export function GenderButtons({
  value: currentValue,
  hint,
  disabled,
  groupRef,
  onChange,
}: {
  value: string | null | undefined;
  hint: Gender | null;
  disabled?: boolean | undefined;
  groupRef?: Ref<HTMLSpanElement>;
  onChange: (value: Gender | null) => void;
}): JSX.Element {
  const empty = (currentValue?.trim() ?? '') === '';
  return (
    <span
      ref={groupRef}
      role="group"
      aria-label="Confirmar género"
      className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md bg-white p-0.5 align-middle ring-1 ring-inset ring-neutral-200"
    >
      {choices.map(({ value, label, Icon }) => {
        const selected = currentValue === value;
        const suggested = hint === value && empty;
        const action = selected
          ? `${label} confirmado. Volver a pendiente`
          : suggested
            ? `Sugerencia: ${label}. Confirmar`
            : `Confirmar: ${label}`;
        const style = selected
          ? 'border-neutral-900 bg-neutral-900 text-white'
          : suggested
            ? 'border-dashed border-neutral-500 text-neutral-800'
            : 'border-transparent text-neutral-600';
        return (
          <button
            type="button"
            key={value}
            title={action}
            aria-label={action}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => {
              onChange(selected ? null : value);
            }}
            className={`press relative grid h-7 w-9 place-items-center rounded-[4px] border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-700 enabled:hover:brightness-90 disabled:cursor-default [&>svg]:size-3.5 ${style}`}
          >
            <Icon />
            {selected ? (
              <span aria-hidden className="absolute top-0.5 right-0.5 [&>svg]:size-2">
                <CheckIcon />
              </span>
            ) : null}
          </button>
        );
      })}
    </span>
  );
}
