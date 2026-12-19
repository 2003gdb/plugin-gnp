import type { ComponentProps, JSX } from 'react';
import type { CaptureCatalogField } from '@insurance-agent-platform/contracts';
import { Field } from '@/components/ui';
import { currentList, scalarCurrent } from '@/lib/engine-portal/catalog-values';
import { ControlBox } from './controls/field';
import { SelectInput } from './controls/select-input';

interface InputProps {
  readonly metadata: CaptureCatalogField | undefined;
  readonly current: unknown;
  readonly disabled: boolean;
}
function label(code: string): string {
  return code.replaceAll('_', ' ');
}

function ListChoices(props: {
  readonly title: string;
  readonly codes: readonly string[];
  readonly selected: readonly string[];
  readonly disabled: boolean;
}): JSX.Element {
  return (
    <fieldset disabled={props.disabled} className="space-y-2 rounded-xl border p-3">
      <legend className="px-1 text-sm font-medium">{props.title}</legend>
      {props.codes.map((code) => (
        <label key={code} className="flex items-center gap-2 py-1 text-sm">
          <input
            type="checkbox"
            name="codes"
            value={code}
            defaultChecked={props.selected.includes(code)}
          />
          {label(code)}
        </label>
      ))}
    </fieldset>
  );
}

function ListInput(props: InputProps & { readonly metadata: CaptureCatalogField }): JSX.Element {
  const metadata = props.metadata;
  if (metadata.type.kind !== 'multi_enum') return <p>Tipo de lista no disponible.</p>;
  const current = currentList(metadata, props.current);
  if (!current.ok)
    return (
      <p role="alert" className="text-sm text-amber-800">
        El valor actual necesita revisión: no es una lista de códigos reconocidos. No se reemplazará
        automáticamente.
      </p>
    );
  const scopes = metadata.type.scopes;
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">
        Conserva las selecciones de los otros grupos al corregir uno.
      </p>
      {scopes === undefined ? (
        <ListChoices
          title={metadata.prompt}
          codes={metadata.type.values}
          selected={current.value}
          disabled={props.disabled}
        />
      ) : (
        scopes.map((scope) => (
          <ListChoices
            key={scope.question}
            title={scope.prompt ?? metadata.prompt}
            codes={[
              ...scope.codes.map((code) => code.value),
              ...(scope.negative === undefined ? [] : [scope.negative.value]),
            ]}
            selected={current.value}
            disabled={props.disabled}
          />
        ))
      )}
    </div>
  );
}

function EnumInput(props: InputProps & { readonly values: readonly string[] }): JSX.Element {
  const current = scalarCurrent(props.current);
  const title = props.metadata?.prompt ?? 'Nuevo valor';
  return (
    <label className="block space-y-1">
      <span className="text-sm text-neutral-600">{title}</span>
      <ControlBox>
        <SelectInput
          label={title}
          name="value"
          defaultValue={props.values.includes(current) ? current : ''}
          disabled={props.disabled}
          options={[
            { value: '', label: 'Selecciona un valor' },
            ...props.values.map((code) => ({
              value: code,
              label: code === 'true' ? 'Sí' : code === 'false' ? 'No' : label(code),
            })),
          ]}
        />
      </ControlBox>
    </label>
  );
}

function scalarAttributes(
  kind: CaptureCatalogField['type']['kind'] | undefined,
): Pick<ComponentProps<'input'>, 'type' | 'inputMode' | 'maxLength'> {
  if (kind === 'year') return { type: 'text', inputMode: 'numeric', maxLength: 4 };
  if (kind === 'postal_code') return { type: 'text', inputMode: 'numeric', maxLength: 5 };
  if (kind === 'date') return { type: 'date', inputMode: 'text', maxLength: 2000 };
  if (kind === 'email') return { type: 'email', inputMode: 'email', maxLength: 2000 };
  return { type: 'text', inputMode: 'text', maxLength: 2000 };
}
function TextInput(props: InputProps): JSX.Element {
  const metadata = props.metadata;
  return (
    <Field
      label={metadata?.prompt ?? 'Nuevo valor'}
      name="value"
      {...scalarAttributes(metadata?.type.kind)}
      autoComplete="off"
      defaultValue={scalarCurrent(props.current)}
      disabled={props.disabled}
    />
  );
}

export function CaseValueInput(props: InputProps): JSX.Element {
  const metadata = props.metadata;
  if (metadata === undefined) return <TextInput {...props} />;
  if (metadata.type.kind === 'multi_enum') return <ListInput {...props} metadata={metadata} />;
  if (metadata.type.kind === 'enum')
    return <EnumInput {...props} values={metadata.type.values} />;
  if (metadata.type.kind === 'boolean')
    return <EnumInput {...props} values={['true', 'false']} />;
  return <TextInput {...props} />;
}
