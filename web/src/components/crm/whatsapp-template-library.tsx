'use client';

// Ajustes → Plantillas de WhatsApp. One template per case that opens WhatsApp with a message, as
// browser-style tabs named after the case. Only the open template is shown. Saves on its own.
import { useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { updateWhatsAppTemplates } from '@/app/actions/crm';
import { templateSlots, type WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import { SaveError, SaveStatusProvider } from './save-status';
import { useAutosave } from './use-autosave';
import { WhatsAppTemplateEditor } from './whatsapp-template-editor';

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

// Named after the case: an empty case gets a fresh random id, different on the server and browser.
const tabId = (template: WhatsAppTemplate): string =>
  `template-tab-${template.reason ?? template.id}`;

function TemplateTabs(props: {
  templates: readonly WhatsAppTemplate[];
  selectedId: string;
  onSelect: (id: string) => void;
}): JSX.Element {
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const count = props.templates.length;
    const next = props.templates[(index + step + count) % count];
    if (step === 0 || next === undefined) return;
    event.preventDefault();
    props.onSelect(next.id);
    document.getElementById(tabId(next))?.focus();
  };
  return (
    <div className="relative z-10 -mb-px flex items-end gap-0.5 overflow-x-auto">
      <div role="tablist" aria-label="Plantillas" className="flex items-end gap-0.5">
        {props.templates.map((template, index) => {
          const selected = template.id === props.selectedId;
          return (
            <button
              key={template.id}
              id={tabId(template)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="template-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                props.onSelect(template.id);
              }}
              onKeyDown={(event) => {
                move(event, index);
              }}
              className={`h-9 max-w-44 shrink-0 truncate rounded-t-lg border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                selected
                  ? 'border-neutral-200/80 border-b-white bg-white font-medium text-neutral-900'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900'
              }`}
            >
              {template.name}
            </button>
          );
        })}
      </div>
    </div>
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

function TemplateLibrary({ initialTemplates, revision, readOnly }: LibraryProps): JSX.Element {
  const [slots] = useState(() => templateSlots(initialTemplates));
  const { templates, change, flush } = useTemplateLibrary(slots, revision);
  const [selectedId, setSelectedId] = useState(slots[0]?.id);
  const selected = templates.find(({ id }) => id === selectedId) ?? templates[0];
  if (selected === undefined) return <></>;

  return (
    <section aria-labelledby="whatsapp-templates-heading" className="space-y-2">
      <h2 id="whatsapp-templates-heading" className="label-caps px-1 font-medium text-neutral-400">
        Plantillas de WhatsApp
      </h2>
      <div>
        <TemplateTabs templates={templates} selectedId={selected.id} onSelect={setSelectedId} />
        <div
          id="template-panel"
          role="tabpanel"
          aria-labelledby={tabId(selected)}
          className={`rounded-xl border border-neutral-200/80 bg-white ${
            templates[0]?.id === selected.id ? 'rounded-tl-none' : ''
          }`}
        >
          <WhatsAppTemplateEditor
            key={selected.id}
            template={selected}
            readOnly={readOnly}
            onChange={(next) => {
              change(templates.map((template) => (template.id === next.id ? next : template)));
            }}
            onBlur={flush}
          />
          <div className="px-4 empty:hidden">
            <SaveError />
          </div>
        </div>
      </div>
    </section>
  );
}
