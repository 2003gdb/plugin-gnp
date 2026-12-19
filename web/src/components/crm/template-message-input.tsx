'use client';

// The message box of a WhatsApp template. Typing "@" opens a short list of client data
// (name, policy…); picking one writes its {{token}}, shown shaded in the text.
// The shading is a copy of the text behind a transparent textarea, so the caret stays native.
import { useRef, useState, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import { TEMPLATE_VARIABLES, WHATSAPP_TEMPLATE_MAX_LENGTH } from '@/lib/whatsapp/message-template';
import { AtIcon, IconButton } from './icons';

type Variable = (typeof TEMPLATE_VARIABLES)[number];

const TEXT = 'px-3 py-2.5 text-[14px] leading-6 whitespace-pre-wrap wrap-break-word';
const TOKEN = new RegExp(`(\\{\\{(?:${TEMPLATE_VARIABLES.map(({ key }) => key).join('|')})\\}\\})`);

interface Mention {
  start: number;
  matches: readonly Variable[];
  active: number;
  top: number;
  left: number;
}

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The "@query" right before the caret, if the caret is in one. */
function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const start = before.lastIndexOf('@');
  if (start < 0 || (start > 0 && !/\s/.test(before[start - 1] ?? ''))) return null;
  const query = before.slice(start + 1);
  return /^\p{L}{0,20}$/u.test(query) ? { start, query } : null;
}

function fit(element: HTMLTextAreaElement | null): void {
  if (element === null) return;
  element.style.height = 'auto';
  element.style.height = `${String(element.scrollHeight)}px`;
}

function Shading({ text, caretAt }: { text: string; caretAt: number | null }): JSX.Element {
  const head = caretAt === null ? text : text.slice(0, caretAt);
  const parts = (value: string, offset: number): JSX.Element[] =>
    value.split(TOKEN).map((part, index) =>
      TOKEN.test(part) ? (
        <mark
          key={`${String(offset)}-${String(index)}`}
          className="rounded-sm bg-neutral-200/80 text-neutral-900 shadow-[0_0_0_2px] shadow-neutral-200/80"
        >
          {part}
        </mark>
      ) : (
        <span key={`${String(offset)}-${String(index)}`}>{part}</span>
      ),
    );
  return (
    <div aria-hidden className={`${TEXT} pointer-events-none absolute inset-0 text-neutral-900`}>
      {parts(head, 0)}
      {caretAt === null ? null : <span data-caret />}
      {caretAt === null ? null : parts(text.slice(caretAt), 1)}
      {'\n'}
    </div>
  );
}

function VariableMenu({
  mention,
  onPick,
}: {
  mention: Mention;
  onPick: (variable: Variable) => void;
}): JSX.Element {
  return (
    <ul
      id="template-variable-list"
      role="listbox"
      aria-label="Datos del cliente"
      style={{ top: mention.top, left: mention.left }}
      className="absolute z-30 w-64 rounded-lg border border-neutral-200 bg-white p-1 shadow-lg"
    >
      {mention.matches.map((variable, index) => (
        <li
          key={variable.key}
          role="option"
          aria-selected={index === mention.active}
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(variable);
          }}
          className={`cursor-pointer rounded-md px-2 py-1.5 ${
            index === mention.active ? 'bg-neutral-100' : ''
          }`}
        >
          <span className="flex items-baseline justify-between gap-2 text-[13px] text-neutral-900">
            {variable.label}
            <span className="truncate text-xs text-neutral-400">{variable.example}</span>
          </span>
          <span className="block text-xs text-neutral-500">{variable.description}</span>
        </li>
      ))}
    </ul>
  );
}

export function TemplateMessageInput(props: {
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
  /** Tools shown after the @ button, under the box. */
  footer: ReactNode;
}): JSX.Element {
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [mention, setMention] = useState<Mention | null>(null);

  function track(text: string, caret: number): void {
    const found = mentionQuery(text, caret);
    const matches =
      found === null
        ? []
        : TEMPLATE_VARIABLES.filter(({ label }) => fold(label).includes(fold(found.query)));
    if (found === null || matches.length === 0) {
      setMention(null);
      return;
    }
    setMention((current) => ({
      start: found.start,
      matches,
      active: 0,
      top: current?.top ?? 0,
      left: current?.left ?? 0,
    }));
    requestAnimationFrame(() => {
      const marker = box.current?.querySelector<HTMLElement>('[data-caret]');
      const width = box.current?.clientWidth ?? 0;
      if (marker === null || marker === undefined) return;
      setMention((current) =>
        current === null
          ? null
          : {
              ...current,
              top: marker.offsetTop + 26,
              left: Math.max(0, Math.min(marker.offsetLeft, width - 256)),
            },
      );
    });
  }

  function insert(variable: Variable): void {
    const input = field.current;
    if (input === null || mention === null) return;
    const token = `{{${variable.key}}}`;
    const next =
      props.value.slice(0, mention.start) + token + props.value.slice(input.selectionEnd);
    if (next.length > WHATSAPP_TEMPLATE_MAX_LENGTH) return;
    const caret = mention.start + token.length;
    setMention(null);
    props.onChange(next);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(caret, caret);
      fit(input);
    });
  }

  /** The @ button: types "@" at the caret, so the list opens and the shortcut is learnt. */
  function startMention(): void {
    const input = field.current;
    if (input === null) return;
    const at = input.selectionStart;
    const spacer = at > 0 && !/\s/.test(props.value[at - 1] ?? '') ? ' @' : '@';
    const next = props.value.slice(0, at) + spacer + props.value.slice(input.selectionEnd);
    if (next.length > WHATSAPP_TEMPLATE_MAX_LENGTH) return;
    props.onChange(next);
    const caret = at + spacer.length;
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(caret, caret);
      track(next, caret);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (mention === null) return;
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0) {
      event.preventDefault();
      const count = mention.matches.length;
      setMention({ ...mention, active: (mention.active + step + count) % count });
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      const picked = mention.matches[mention.active];
      if (picked === undefined) return;
      event.preventDefault();
      insert(picked);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setMention(null);
    }
  }

  return (
    <div className="space-y-2">
      <div
        ref={box}
        className="relative rounded-md bg-white ring-1 ring-inset ring-neutral-200 focus-within:ring-neutral-300"
      >
        <Shading text={props.value} caretAt={mention?.start ?? null} />
        <textarea
          ref={(element) => {
            field.current = element;
            fit(element);
          }}
          aria-label="Mensaje"
          aria-autocomplete="list"
          aria-expanded={mention !== null}
          aria-controls={mention === null ? undefined : 'template-variable-list'}
          value={props.value}
          readOnly={props.readOnly}
          maxLength={WHATSAPP_TEMPLATE_MAX_LENGTH}
          rows={4}
          placeholder="¡Hola @Nombre! ¿Cómo estás? Te escribo por…"
          onChange={(event) => {
            props.onChange(event.target.value);
            fit(event.target);
            track(event.target.value, event.target.selectionStart);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setMention(null);
            props.onBlur();
          }}
          className={`${TEXT} relative block min-h-32 w-full resize-none overflow-hidden bg-transparent text-transparent caret-neutral-900 outline-none placeholder:text-neutral-400 selection:bg-neutral-300/60`}
        />
        {mention === null ? null : <VariableMenu mention={mention} onPick={insert} />}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {props.readOnly ? null : (
          <IconButton label="Insertar dato del cliente (@)" onClick={startMention}>
            <AtIcon />
          </IconButton>
        )}
        {props.footer}
      </div>
    </div>
  );
}
