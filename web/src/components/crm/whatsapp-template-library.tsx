'use client';

// Ajustes → Plantillas de WhatsApp. Templates sit as browser-style tabs; "+" at the end of the
// bar adds one. Only the open template is shown. Saves on its own.
import { useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { updateWhatsAppTemplates } from '@/app/actions/crm';
import { WHATSAPP_TEMPLATE_LIMIT, type WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import { Button } from './controls/button';
import { IconButton, PlusIcon } from './icons';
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

const tabName = (template: WhatsAppTemplate): string =>
  template.name.trim() === '' ? 'Sin título' : template.name;

function TemplateTabs(props: {
  templates: readonly WhatsAppTemplate[];
  selectedId: string;
  onSelect: (id: string) => void;
  onCreate: (() => void) | null;
}): JSX.Element {
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const count = props.templates.length;
    const next = props.templates[(index + step + count) % count];
    if (step === 0 || next === undefined) return;
    event.preventDefault();
    props.onSelect(next.id);
    document.getElementById(`template-tab-${next.id}`)?.focus();
  };
  return (
    <div className="relative z-10 -mb-px flex items-end gap-0.5 overflow-x-auto">
      <div role="tablist" aria-label="Plantillas" className="flex items-end gap-0.5">
        {props.templates.map((template, index) => {
          const selected = template.id === props.selectedId;
          return (
            <button
              key={template.id}
              id={`template-tab-${template.id}`}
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
              {tabName(template)}
            </button>
          );
        })}
      </div>
      {props.onCreate === null ? null : (
        <span className="mb-1 ml-0.5">
          <IconButton label="Nueva plantilla" onClick={props.onCreate}>
            <PlusIcon />
          </IconButton>
        </span>
      )}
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

  function change(next: WhatsAppTemplate[], immediate = false): void {
    latest.current = next;
    setTemplates(next);
    if (immediate) autosave.now(next);
    else autosave.schedule(next);
  }

  return { templates, change, flush: autosave.flush };
}

interface Removed {
  template: WhatsAppTemplate;
  index: number;
}

/** Shown for a few seconds after a delete: the template comes back with "Deshacer". */
function UndoBar({ onUndo }: { onUndo: () => void }): JSX.Element {
  return (
    <div
      role="status"
      className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-lg"
    >
      Plantilla eliminada
      <button
        type="button"
        onClick={onUndo}
        className="font-medium underline underline-offset-2 hover:text-neutral-300"
      >
        Deshacer
      </button>
    </div>
  );
}

const UNDO_MS = 6000;

function TemplateLibrary({ initialTemplates, revision, readOnly }: LibraryProps): JSX.Element {
  const { templates, change, flush } = useTemplateLibrary(initialTemplates, revision);
  const [selectedId, setSelectedId] = useState(initialTemplates[0]?.id);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const selected = templates.find(({ id }) => id === selectedId) ?? templates[0];
  const canCreate = !readOnly && templates.length < WHATSAPP_TEMPLATE_LIMIT;

  function createTemplate(): void {
    const id = crypto.randomUUID();
    change([...templates, { id, name: 'Nueva plantilla', message: '', reason: null }], true);
    setSelectedId(id);
    requestAnimationFrame(() => {
      const name = document.querySelector<HTMLInputElement>('#whatsapp-template-name');
      name?.focus();
      name?.select();
    });
  }

  function remove(template: WhatsAppTemplate): void {
    const index = templates.findIndex(({ id }) => id === template.id);
    const remaining = templates.filter(({ id }) => id !== template.id);
    setSelectedId(remaining[Math.max(0, index - 1)]?.id);
    change(remaining, true);
    setRemoved({ template, index });
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => {
      setRemoved(null);
    }, UNDO_MS);
  }

  function undo(): void {
    if (removed === null) return;
    clearTimeout(undoTimer.current);
    // Its "Usar cuando" may have gone to another template meanwhile; one template per case.
    const taken = templates.some(({ reason }) => reason === removed.template.reason);
    const back = { ...removed.template, reason: taken ? null : removed.template.reason };
    change([...templates.slice(0, removed.index), back, ...templates.slice(removed.index)], true);
    setSelectedId(back.id);
    setRemoved(null);
  }

  return (
    <section aria-labelledby="whatsapp-templates-heading" className="space-y-2">
      <h2 id="whatsapp-templates-heading" className="label-caps px-1 font-medium text-neutral-400">
        Plantillas de WhatsApp
      </h2>
      {selected === undefined ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-4 py-3">
          <p className="text-[13px] text-neutral-500">
            Mensajes listos para abrir WhatsApp desde Por atender.
          </p>
          {canCreate ? (
            <Button size="sm" icon={<PlusIcon />} onClick={createTemplate}>
              Crear plantilla
            </Button>
          ) : null}
        </div>
      ) : (
        <div>
          <TemplateTabs
            templates={templates}
            selectedId={selected.id}
            onSelect={setSelectedId}
            onCreate={canCreate ? createTemplate : null}
          />
          <div
            id="template-panel"
            role="tabpanel"
            aria-labelledby={`template-tab-${selected.id}`}
            className={`rounded-xl border border-neutral-200/80 bg-white ${
              templates[0]?.id === selected.id ? 'rounded-tl-none' : ''
            }`}
          >
            <WhatsAppTemplateEditor
              key={selected.id}
              template={selected}
              templates={templates}
              readOnly={readOnly}
              onChange={(next) => {
                change(templates.map((template) => (template.id === next.id ? next : template)));
              }}
              onBlur={flush}
              onDelete={() => {
                remove(selected);
              }}
            />
            <div className="px-4 empty:hidden">
              <SaveError />
            </div>
          </div>
        </div>
      )}
      {removed === null ? null : <UndoBar onUndo={undo} />}
    </section>
  );
}
