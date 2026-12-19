'use client';

// One field of a person, car or policy: it looks like text, a click edits it and it saves by itself.
// Every change still lands in field_changes (who, when, old value).
import { useState, type JSX } from 'react';
import { withCommonOptions } from '@/lib/crm/common-options';
import type { FieldDef } from '@/lib/crm/portfolio-fields';
import { useContactEditing, type RowTarget } from '../contact-editing';
import { FieldControl, inputText, settledText, type ChangeKind } from '../controls/field-control';
import { policyEditKey } from '../policy-edit-history';
import { useAutosave } from '../use-autosave';
import { PAYMENT_CHANNELS } from './policy-receipts';

export { shownNumber } from '../controls/field-control';

const channelLabel = (value: string): string =>
  PAYMENT_CHANNELS.find(([code]) => code === value.trim())?.[1] ?? value;
const channelCode = (label: string): string =>
  PAYMENT_CHANNELS.find(([, text]) => text.toLowerCase() === label.trim().toLowerCase())?.[0] ??
  label;

export function FieldRow(props: {
  def: FieldDef;
  value: unknown;
  target: RowTarget;
  suggestions?: readonly string[];
  stacked?: boolean;
  bare?: boolean | undefined;
}): JSX.Element {
  const { def, value, target } = props;
  const editing = useContactEditing();
  const revision =
    target.entity === 'policy'
      ? editing.restoredPolicyFields.get(policyEditKey(target.id, def.field))
      : undefined;
  const isChoice =
    def.entity === 'contact' &&
    def.kind === 'text' &&
    withCommonOptions(def.field, props.suggestions) !== undefined;
  return (
    <AutosaveField
      key={revision}
      def={def}
      initial={
        def.field === 'payment_channel'
          ? channelLabel(inputText(def, value))
          : inputText(def, value)
      }
      disabled={editing.blocked}
      stacked={props.stacked}
      bare={props.bare}
      suggestions={
        def.field === 'payment_channel'
          ? PAYMENT_CHANNELS.map(([, label]) => label)
          : isChoice
            ? undefined
            : props.suggestions
      }
      choices={isChoice ? withCommonOptions(def.field, props.suggestions) : undefined}
      commit={(raw) =>
        editing.saveRow(target, def.field, def.field === 'payment_channel' ? channelCode(raw) : raw)
      }
    />
  );
}

/** The field with its own text, saving by itself: typing after a moment, a choice at once. */
function AutosaveField(props: {
  def: FieldDef;
  initial: string;
  disabled: boolean;
  stacked: boolean | undefined;
  bare: boolean | undefined;
  suggestions: readonly string[] | undefined;
  choices: readonly string[] | undefined;
  commit: (raw: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}): JSX.Element {
  const { def } = props;
  const [value, setValue] = useState(props.initial);
  const autosave = useAutosave(props.commit);
  const settle = (raw: string): string =>
    def.field === 'payment_channel' ? channelLabel(raw) : settledText(def, raw);
  return (
    <FieldControl
      def={def}
      value={value}
      stacked={props.stacked}
      bare={props.bare}
      disabled={props.disabled}
      suggestions={props.suggestions}
      choices={props.choices}
      dirty={props.stacked === true ? value !== props.initial : undefined}
      onChange={(next: string, kind: ChangeKind) => {
        setValue(next);
        if (kind === 'pick') autosave.now(next);
        else autosave.schedule(next);
      }}
      onBlur={() => {
        autosave.flush();
        setValue(settle(value));
      }}
    />
  );
}
