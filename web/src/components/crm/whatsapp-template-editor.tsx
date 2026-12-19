'use client';

// One template open in its tab: name, message, and a row of small tools under the message.
// The preview and the delete confirmation appear only when asked for.
import { useState, type JSX } from 'react';
import {
  renderWhatsAppTemplate,
  TEMPLATE_REASONS,
  TEMPLATE_VARIABLES,
  WHATSAPP_TEMPLATE_NAME_MAX_LENGTH,
  type TemplateReason,
  type WhatsAppTemplate,
} from '@/lib/whatsapp/message-template';
import { Button } from './controls/button';
import { CONTROL, ControlBox } from './controls/field';
import { SelectInput, type SelectOption } from './controls/select-input';
import { EyeIcon, IconButton, TrashIcon } from './icons';
import { SaveIndicator } from './save-status';
import { TemplateMessageInput } from './template-message-input';

const EXAMPLE_VALUES = {
  nombre: TEMPLATE_VARIABLES[0].example,
  cliente: TEMPLATE_VARIABLES[1].example,
  poliza: TEMPLATE_VARIABLES[2].example,
  numero_poliza: TEMPLATE_VARIABLES[3].example,
};

/** "Usar cuando …": the Por atender case each template answers, in plain words. */
const WHEN: Readonly<Record<TemplateReason, string>> = {
  cobranza: 'Hay un pago pendiente',
  rechazo: 'Se rechazó un cobro',
  renovacion: 'La póliza está por vencer',
  cancelacion: 'La póliza se canceló',
  general: 'Cualquier otro caso',
};

interface EditorProps {
  template: WhatsAppTemplate;
  templates: readonly WhatsAppTemplate[];
  readOnly: boolean;
  onChange: (template: WhatsAppTemplate) => void;
  onBlur: () => void;
  onDelete: () => void;
}

function Preview({ message }: { message: string }): JSX.Element {
  const text = renderWhatsAppTemplate(message, EXAMPLE_VALUES);
  return (
    <div className="rounded-md bg-neutral-50 p-3">
      <p className="mb-2 text-xs text-neutral-500">Así lo verá {EXAMPLE_VALUES.cliente}</p>
      {text === '' ? (
        <p className="text-[13px] text-neutral-400">Escribe un mensaje para verlo aquí.</p>
      ) : (
        <p className="w-fit max-w-[90%] rounded-xl rounded-tl-sm bg-white px-3 py-2 text-[14px] leading-6 wrap-break-word whitespace-pre-wrap text-neutral-900 ring-1 ring-neutral-200">
          {text}
        </p>
      )}
    </div>
  );
}

function ReasonSelect({ template, templates, readOnly, onChange }: EditorProps): JSX.Element {
  const options: SelectOption<TemplateReason | ''>[] = [
    { value: '', label: 'Ningún caso' },
    ...TEMPLATE_REASONS.filter(
      ([reason]) =>
        reason === template.reason ||
        !templates.some((other) => other.id !== template.id && other.reason === reason),
    ).map(([value]) => ({ value, label: WHEN[value] })),
  ];
  return (
    <div className="flex w-72 items-center gap-1.5">
      <span className="shrink-0 text-xs text-neutral-500">Usar cuando</span>
      <div className="min-w-0 flex-1">
        <ControlBox>
          <SelectInput
            label="Usar cuando, en Por atender"
            value={template.reason ?? ''}
            options={options}
            disabled={readOnly}
            onChange={(value) => {
              onChange({ ...template, reason: value === '' ? null : value });
            }}
          />
        </ControlBox>
      </div>
    </div>
  );
}

export function WhatsAppTemplateEditor(props: EditorProps): JSX.Element {
  const { template, readOnly, onChange, onBlur } = props;
  const [preview, setPreview] = useState(false);
  return (
    <div className="space-y-3 p-4">
      <input
        id="whatsapp-template-name"
        aria-label="Nombre de la plantilla"
        value={template.name}
        readOnly={readOnly}
        placeholder="Nombre de la plantilla"
        maxLength={WHATSAPP_TEMPLATE_NAME_MAX_LENGTH}
        onChange={(event) => {
          onChange({ ...template, name: event.target.value });
        }}
        onBlur={onBlur}
        className={`${CONTROL} -mx-2 w-[calc(100%+1rem)] text-[15px] font-medium`}
      />
      <TemplateMessageInput
        value={template.message}
        readOnly={readOnly}
        onChange={(message) => {
          onChange({ ...template, message });
        }}
        onBlur={onBlur}
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              icon={<EyeIcon />}
              aria-pressed={preview}
              className={preview ? 'bg-neutral-100 text-neutral-900' : ''}
              onClick={() => {
                setPreview(!preview);
              }}
            >
              Vista previa
            </Button>
            <span className="ml-auto flex items-center gap-2">
              <SaveIndicator />
              <ReasonSelect {...props} />
              {readOnly ? null : (
                <IconButton label="Eliminar plantilla" onClick={props.onDelete}>
                  <TrashIcon />
                </IconButton>
              )}
            </span>
          </>
        }
      />
      {preview ? <Preview message={template.message} /> : null}
    </div>
  );
}
