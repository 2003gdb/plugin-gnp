// Sofia's client panel in the /demo/crm animation: header, tabs, the details with autosave, and the
// conversation with the pause switch. Mirrors the real client drawer with made-up English content.
import type { JSX, ReactNode } from 'react';
import { Avatar } from '@/components/crm/avatar';
import { DEMO_STAGES, SOFIA, SOFIA_FACTS, SOFIA_THREAD } from './crm-demo-data';
import type { CrmFrame } from './crm-demo-timeline';
import { StagePill } from './crm-demo-table';

const DOT = {
  blue: 'bg-sky-500',
  violet: 'bg-indigo-500',
  amber: 'bg-amber-500',
  green: 'bg-emerald-500',
  gray: 'bg-neutral-400',
} as const;

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section>
      <h3 className="label-caps pb-2 font-medium text-neutral-400">{title}</h3>
      <div className="grid grid-cols-[150px_minmax(0,1fr)] items-center gap-y-2 text-[13.5px]">
        {children}
      </div>
    </section>
  );
}

const Label = ({ children }: { children: ReactNode }): JSX.Element => (
  <span className="text-neutral-500">{children}</span>
);

function SaveIndicator({ save }: { save: CrmFrame['save'] }): JSX.Element {
  if (save === 'saving') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-neutral-500">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400" />
        Saving…
      </span>
    );
  }
  return (
    <span
      className={`flex items-center gap-1 text-xs text-neutral-500 transition-opacity duration-500 ${save === 'saved' ? 'opacity-100' : 'opacity-0'}`}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <path d="m5 12 5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Saved
    </span>
  );
}

function StageMenu({ frame }: { frame: CrmFrame }): JSX.Element {
  return (
    <div className="absolute top-full left-0 z-10 mt-1 w-52 rounded-xl border border-neutral-200/80 bg-white p-1 shadow-lg shadow-neutral-900/5">
      {DEMO_STAGES.map((stage) => (
        <span
          key={stage.value}
          data-target={stage.value === 'quoted' ? 'stage-quoted' : undefined}
          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-neutral-700 ${
            stage.value === 'quoted' && frame.cursor.to === 'stage-quoted' ? 'bg-neutral-100' : ''
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${DOT[stage.tone]}`} />
          {stage.label}
          {stage.value === frame.stage ? <span className="ml-auto">✓</span> : null}
        </span>
      ))}
    </div>
  );
}

function Notes({ note, focused }: { note: string; focused: boolean }): JSX.Element {
  return (
    <section>
      <h3 className="label-caps pb-2 font-medium text-neutral-400">Notes</h3>
      <div
        data-target="notes"
        className={`min-h-[64px] rounded-lg border px-3 py-2 text-[13.5px] ${focused ? 'border-neutral-400 ring-4 ring-neutral-900/5' : 'border-neutral-200'}`}
      >
        {note === '' && !focused ? (
          <span className="text-neutral-400">Personal and sales notes</span>
        ) : (
          <span>
            {note}
            {focused ? (
              <span className="caret ml-px inline-block h-[15px] w-px translate-y-[3px] bg-neutral-900" />
            ) : null}
          </span>
        )}
      </div>
    </section>
  );
}

function Details({ frame }: { frame: CrmFrame }): JSX.Element {
  return (
    <div className="space-y-5">
      <div className="h-4">
        <SaveIndicator save={frame.save} />
      </div>
      <Section title="Relationship">
        <Label>Stage</Label>
        <span className="relative">
          <span
            data-target="stage"
            className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 ${frame.menu ? 'border-neutral-300 bg-neutral-50' : 'border-transparent'}`}
          >
            <StagePill stage={frame.stage} />
            <span className="text-neutral-400">▾</span>
          </span>
          {frame.menu ? <StageMenu frame={frame} /> : null}
        </span>
        <Label>Type</Label>
        <span>{SOFIA.type}</span>
        <Label>Lines</Label>
        <span className="flex gap-1.5">
          {['Auto', 'Life', 'Health', 'Home'].map((line, index) => (
            <span
              key={line}
              className={`rounded-full px-2.5 py-0.5 text-[12.5px] ${index === 0 ? 'bg-neutral-900 text-white' : 'border border-neutral-200 text-neutral-500'}`}
            >
              {line}
            </span>
          ))}
        </span>
      </Section>
      <Section title="Collected by the assistant">
        {SOFIA_FACTS.map((fact) => (
          <FactRow key={fact.label} label={fact.label} value={fact.value} />
        ))}
        <Label>Documents</Label>
        <span className="flex items-center gap-2">
          <span className="h-6 w-9 rounded-[3px] border border-neutral-200 bg-gradient-to-br from-[#eef2f6] to-[#c9d6e3]" />
          Registration card
          <span className="text-emerald-600">✓</span>
        </span>
      </Section>
      <Notes note={frame.note} focused={frame.focus === 'note'} />
    </div>
  );
}

function FactRow({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <>
      <Label>{label}</Label>
      <span className="truncate">{value}</span>
    </>
  );
}

function Conversation(): JSX.Element {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg bg-neutral-50 px-3 py-2.5 text-[13px]">
        <span className="font-medium">Assistant answering this client</span>
        <span className="relative h-[18px] w-[30px] rounded-full bg-emerald-500">
          <span className="absolute top-[2px] left-[14px] h-3.5 w-3.5 rounded-full bg-white shadow-sm" />
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {SOFIA_THREAD.map((message, index) => (
          <span
            key={index}
            className={`max-w-[78%] rounded-2xl px-3 py-1.5 text-[13px] leading-[18px] ${
              message.from === 'customer'
                ? 'self-start bg-neutral-100 text-neutral-900'
                : 'self-end bg-emerald-50 text-emerald-950'
            }`}
          >
            {message.text}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ClientPanel({ frame }: { frame: CrmFrame }): JSX.Element {
  const tabs = [
    { id: 'tab-details', label: 'Details', active: frame.tab === 'details' },
    { id: 'tab-conversation', label: 'Conversation', active: frame.tab === 'conversation' },
    { id: undefined, label: 'Case files', active: false },
  ];
  return (
    <>
      <div
        className={`absolute inset-0 bg-neutral-900/15 transition-opacity duration-300 ${frame.panel ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        className={`absolute inset-y-2 right-2 flex w-[540px] flex-col overflow-hidden rounded-xl border border-neutral-200/80 bg-white shadow-[-12px_0_40px_rgba(0,0,0,0.08)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${frame.panel ? 'translate-x-0' : 'translate-x-[calc(100%+24px)]'}`}
      >
        <div className="flex items-center gap-3 px-5 pt-5 pb-4">
          <Avatar name={SOFIA.name} fallback={SOFIA.phone} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">{SOFIA.name}</span>
            <span className="block text-[13px] text-neutral-500">{SOFIA.phone}</span>
          </span>
          <StagePill stage={frame.stage} />
          <span
            data-target="close"
            className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </span>
        </div>
        <div className="flex gap-4 border-b border-neutral-200 px-5">
          {tabs.map((tab) => (
            <span
              key={tab.label}
              data-target={tab.id}
              className={`border-b-2 py-3 text-[13px] ${tab.active ? 'border-neutral-900 font-medium' : 'border-transparent text-neutral-500'}`}
            >
              {tab.label}
            </span>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
          {frame.tab === 'details' ? <Details frame={frame} /> : <Conversation />}
        </div>
      </div>
    </>
  );
}
