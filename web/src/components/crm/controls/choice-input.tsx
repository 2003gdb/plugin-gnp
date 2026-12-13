'use client';

// A text field with common answers: a drop-down with the most common first and "Otro…". Picking
// "Otro…" turns the drop-down into a box to write the answer, with a button to go back to the list,
// so the field keeps its one-line height. Saved as plain text, so a value written before opens as
// "Otro".
import { useState, type JSX } from 'react';
import { ListIcon, IconButton } from '../icons';
import { SelectInput } from './select-input';
import { TextInput } from './text-input';

const OTHER = '__other__';

export function ChoiceInput(props: {
  label: string;
  value: string;
  choices: readonly string[];
  /** How a choice reads in the list (a flag before a country); what is saved stays the plain name. */
  labelOf?: ((choice: string) => string) | undefined;
  onChange: (value: string, kind: 'typing' | 'pick') => void;
  onBlur?: (() => void) | undefined;
  disabled?: boolean | undefined;
  dirty?: boolean | undefined;
}): JSX.Element {
  const { value, choices } = props;
  const labelOf = props.labelOf ?? ((choice: string): string => choice);
  const match = choices.find((choice) => choice.toLowerCase() === value.trim().toLowerCase());
  const written = match === undefined && value !== '';
  const [other, setOther] = useState(written);
  const [text, setText] = useState(written ? value : '');
  if (other)
    return (
      <div className="flex items-center gap-1 pr-1">
        <div className="min-w-0 flex-1">
          <TextInput
            label={`${props.label}: otro`}
            value={text}
            placeholder="Escribe cuál"
            autoFocus={!written}
            disabled={props.disabled}
            dirty={props.dirty}
            onChange={(next) => {
              setText(next);
              props.onChange(next, 'typing');
            }}
            onBlur={props.onBlur}
          />
        </div>
        <IconButton
          label="Elegir de la lista"
          disabled={props.disabled === true}
          onClick={() => {
            setOther(false);
          }}
        >
          <ListIcon />
        </IconButton>
      </div>
    );
  return (
    <SelectInput
      label={props.label}
      value={match ?? value}
      disabled={props.disabled}
      dirty={props.dirty}
      options={[
        { value: '', label: '—' },
        ...(written ? [{ value, label: labelOf(value) }] : []),
        ...choices.map((choice) => ({ value: choice, label: labelOf(choice) })),
        { value: OTHER, label: 'Otro…' },
      ]}
      onChange={(next) => {
        if (next === OTHER) {
          setOther(true);
          return;
        }
        setText('');
        props.onChange(next, 'pick');
      }}
    />
  );
}
