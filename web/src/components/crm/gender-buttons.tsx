import type { JSX, Ref } from 'react';
import type { Gender } from '@/lib/crm/gender/resolve';
import { CheckIcon, FemaleIcon, MaleIcon } from './icons';

// Pink for Mujer, blue for Hombre: the same hues as the gender icon on policy cards. A gender we can
// assume from the CURP or the name shows filled like a saved one; one tap saves it or the other.
const choices = [
  {
    value: 'femenino',
    label: 'Mujer',
    Icon: FemaleIcon,
    selected: 'border-pink-500 bg-pink-500 text-white',
    idle: 'border-transparent text-pink-500',
  },
  {
    value: 'masculino',
    label: 'Hombre',
    Icon: MaleIcon,
    selected: 'border-sky-600 bg-sky-600 text-white',
    idle: 'border-transparent text-sky-600',
  },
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
      {choices.map(({ value, label, Icon, ...tone }) => {
        const saved = currentValue === value;
        const assumed = hint === value && empty;
        const action = saved
          ? `${label}. Quitar`
          : assumed
            ? `${label} (asumido). Guardar`
            : `Cambiar a ${label}`;
        const style = saved || assumed ? tone.selected : tone.idle;
        return (
          <button
            type="button"
            key={value}
            title={action}
            aria-label={action}
            aria-pressed={saved || assumed}
            disabled={disabled}
            onClick={() => {
              onChange(saved ? null : value);
            }}
            className={`press relative grid h-7 w-9 place-items-center rounded-[4px] border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-700 enabled:hover:brightness-90 disabled:cursor-default [&>svg]:size-3.5 ${style}`}
          >
            <Icon />
            {saved ? (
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
