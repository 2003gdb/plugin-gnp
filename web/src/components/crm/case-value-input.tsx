import type { JSX } from 'react';
import type { FieldCaptureField } from '@insurance-agent-platform/contracts';
import { Field } from '@/components/ui';
import { currentList, scalarCurrent } from '@/lib/engine-portal/catalog-values';

interface InputProps {
  readonly metadata: FieldCaptureField | undefined;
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

function ListInput(props: InputProps & { readonly metadata: FieldCaptureField }): JSX.Element {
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

function SelectInput(props: InputProps & { readonly values: readonly string[] }): JSX.Element {
  const current = scalarCurrent(props.current);
  return (
    <label className="block space-y-1">
      <span className="text-sm text-neutral-600">{props.metadata?.prompt ?? 'Nuevo valor'}</span>
      <select
        name="value"
        defaultValue={props.values.includes(current) ? current : ''}
        disabled={props.disabled}
        className="w-full rounded-xl border bg-white px-4 py-3"
      >
        <option value="">Selecciona un valor</option>
        {props.values.map((code) => (
          <option key={code} value={code}>
            {code === 'true' ? 'Sí' : code === 'false' ? 'No' : label(code)}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextInput(props: InputProps): JSX.Element {
  const metadata = props.metadata;
  const year = metadata?.type.kind === 'year';
  return (
    <Field
      label={metadata?.prompt ?? 'Nuevo valor'}
      name="value"
      autoComplete="off"
      defaultValue={scalarCurrent(props.current)}
      disabled={props.disabled}
      maxLength={year ? 4 : 2000}
      inputMode={year ? 'numeric' : 'text'}
    />
  );
}

export function CaseValueInput(props: InputProps): JSX.Element {
  const metadata = props.metadata;
  if (metadata === undefined) return <TextInput {...props} />;
  switch (metadata.type.kind) {
    case 'multi_enum':
      return <ListInput {...props} metadata={metadata} />;
    case 'enum':
      return <SelectInput {...props} values={metadata.type.values} />;
    case 'boolean':
      return <SelectInput {...props} values={['true', 'false']} />;
    case 'text':
    case 'year':
    case 'postal_location':
      return <TextInput {...props} />;
  }
}
