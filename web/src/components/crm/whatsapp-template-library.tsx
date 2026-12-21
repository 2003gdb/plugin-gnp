'use client';

// Ajustes → Plantillas de WhatsApp. Every case that opens WhatsApp with a message, grouped by where
// it is used, General last. A row opens its editor. Saves on its own.
import { useRef, useState, type JSX, type ReactNode } from 'react';
import { updateWhatsAppTemplates } from '@/app/actions/crm';
import {
  renderWhatsAppTemplate,
  templateMessageFor,
  templateSlots,
  type WhatsAppTemplate,
} from '@/lib/whatsapp/message-template';
import { TEMPLATE_CASES, type TemplateGroup } from '@/lib/whatsapp/template-cases';
import { ChevronIcon } from './icons';
import { SaveError, SaveStatusProvider } from './save-status';
import { useAutosave } from './use-autosave';
import { EXAMPLE_VALUES, WhatsAppTemplateEditor } from './whatsapp-template-editor';

interface LibraryProps {
  initialTemplates: WhatsAppTemplate[];
  revision: number;
  readOnly: boolean;
}

export function WhatsAppTemplateLibrary(props: LibraryProps): JSX.Element {
  return (
    <SaveStatusProvider>
      <TemplateLibrary {...props} />
    </SaveStatusProvider>
  );
}

function useTemplateLibrary(initialTemplates: WhatsAppTemplate[], initialRevision: number) {
  const [templates, setTemplates] = useState(initialTemplates);
  const latest = useRef(initialTemplates);
  const revision = useRef(initialRevision);
  const queue = useRef(Promise.resolve());
  const autosave = useAutosave<WhatsAppTemplate[]>(() => {
    const save = queue.current.then(async () => {
      const result = await updateWhatsAppTemplates(latest.current, revision.current);
      if (result.ok) revision.current += 1;
      return result;
    });
    queue.current = save.then(
      () => undefined,
      () => undefined,
    );
    return save;
  });

  function change(next: WhatsAppTemplate[]): void {
    latest.current = next;
    setTemplates(next);
    autosave.schedule(next);
  }

  return { templates, change, flush: autosave.flush };
}

const GROUPS = ['Por atender', 'Calendario', null] as const;

const groupOf = (template: WhatsAppTemplate): TemplateGroup =>
  TEMPLATE_CASES.find(({ key }) => key === template.reason)?.group ?? null;

function TemplateRow(props: {
  template: WhatsAppTemplate;
  preview: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}): JSX.Element {
  const panelId = `template-${props.template.reason ?? props.template.id}`;
  return (
    <li>
      <button
        type="button"
        aria-expanded={props.open}
        aria-controls={panelId}
        onClick={props.onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        <span className="min-w-0 flex-1 text-[14px] text-neutral-900 sm:w-56 sm:flex-none">{props.template.name}</span>
        <span className="hidden min-w-0 flex-1 truncate text-[13px] text-neutral-400 sm:block">
          {props.open ? '' : props.preview}
        </span>
        <span
          className={`shrink-0 text-neutral-400 transition-transform ${props.open ? 'rotate-90' : ''}`}
        >
          <ChevronIcon />
        </span>
      </button>
      {props.open && (
        <div id={panelId} className="border-t border-neutral-100">
          {props.children}
        </div>
      )}
    </li>
  );
}

function TemplateLibrary({ initialTemplates, revision, readOnly }: LibraryProps): JSX.Element {
  const [slots] = useState(() => templateSlots(initialTemplates));
  const { templates, change, flush } = useTemplateLibrary(slots, revision);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section aria-labelledby="whatsapp-templates-heading" className="space-y-2">
      <h2 id="whatsapp-templates-heading" className="label-caps px-1 font-medium text-neutral-400">
        Plantillas de WhatsApp
      </h2>
      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        {GROUPS.map((group) => (
          <div key={group ?? 'general'} className="border-neutral-200/80 not-first:border-t">
            {group !== null && (
              <p className="px-4 pt-3 pb-1 text-xs text-neutral-400">{group}</p>
            )}
            <ul className="divide-y divide-neutral-100">
              {templates
                .filter((template) => groupOf(template) === group)
                .map((template) => (
                  <TemplateRow
                    key={template.id}
                    template={template}
                    preview={
                      template.reason === null
                        ? ''
                        : renderWhatsAppTemplate(
                            templateMessageFor(templates, template.reason),
                            EXAMPLE_VALUES,
                          )
                    }
                    open={openId === template.id}
                    onToggle={() => {
                      setOpenId(openId === template.id ? null : template.id);
                    }}
                  >
                    <WhatsAppTemplateEditor
                      template={template}
                      readOnly={readOnly}
                      onChange={(next) => {
                        change(templates.map((item) => (item.id === next.id ? next : item)));
                      }}
                      onBlur={flush}
                    />
                  </TemplateRow>
                ))}
            </ul>
          </div>
        ))}
        <div className="px-4 empty:hidden">
          <SaveError />
        </div>
      </div>
    </section>
  );
}
