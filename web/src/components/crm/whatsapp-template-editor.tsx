'use client';

// One template open in its tab: its message and a preview. The tab names the case it is for.
import { useState, type JSX } from 'react';
import {
  renderWhatsAppTemplate,
  TEMPLATE_VARIABLES,
  type WhatsAppTemplate,
} from '@/lib/whatsapp/message-template';
import { Button } from './controls/button';
import { EyeIcon } from './icons';
import { SaveIndicator } from './save-status';
import { TemplateMessageInput } from './template-message-input';

export const EXAMPLE_VALUES = {
  nombre: TEMPLATE_VARIABLES[0].example,
  cliente: TEMPLATE_VARIABLES[1].example,
  poliza: TEMPLATE_VARIABLES[2].example,
  numero_poliza: TEMPLATE_VARIABLES[3].example,
  auto: TEMPLATE_VARIABLES[4].example,
};

interface EditorProps {
  template: WhatsAppTemplate;
  readOnly: boolean;
  onChange: (template: WhatsAppTemplate) => void;
  onBlur: () => void;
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

export function WhatsAppTemplateEditor(props: EditorProps): JSX.Element {
  const { template, readOnly, onChange, onBlur } = props;
  const [preview, setPreview] = useState(false);
  return (
    <div className="space-y-3 p-4">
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
            <span className="ml-auto">
              <SaveIndicator />
            </span>
          </>
        }
      />
      {preview ? <Preview message={template.message} /> : null}
    </div>
  );
}
