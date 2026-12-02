// The CRM screen behind the panel: the portal's sidebar and the clients table, drawn from the demo
// frame. Markup mirrors the real CRM (components/crm, components/shell) with made-up English content.
import type { JSX } from 'react';
import { Avatar, Pill } from '@/components/crm/avatar';
import { ChatIcon, GearIcon, LogoutIcon, PeopleIcon } from '@/components/shell/nav-icons';
import { DEMO_STAGES, OTHER_CLIENTS, SOFIA } from './crm-demo-data';
import type { DemoClient, DemoStage } from './crm-demo-data';
import type { CrmFrame } from './crm-demo-timeline';

const COLUMNS = ['Name', 'Stage', 'Type', 'Lines', 'Last contact'];
const GRID = 'grid grid-cols-[minmax(0,2.3fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.1fr)_120px]';
const TABS = ['All', 'Prospects', 'Clients', 'Former'];

export function StagePill({ stage }: { stage: DemoStage }): JSX.Element {
  const found = DEMO_STAGES.find((s) => s.value === stage);
  return <Pill tone={found?.tone ?? 'gray'}>{found?.label ?? stage}</Pill>;
}

export function DemoSidebar(): JSX.Element {
  const items = [
    { label: 'Clients', Icon: PeopleIcon, active: true },
    { label: 'Test assistant', Icon: ChatIcon, active: false },
    { label: 'Settings', Icon: GearIcon, active: false },
  ];
  return (
    <aside className="flex w-[220px] shrink-0 flex-col px-3 py-4">
      <div className="flex items-center gap-2.5 px-2.5 pb-6">
        <Avatar name="Daniel Ortiz" fallback="" />
        <span className="truncate text-[15px] font-semibold tracking-tight">Daniel Ortiz</span>
      </div>
      <nav className="flex flex-col gap-0.5">
        {items.map(({ label, Icon, active }) => (
          <span
            key={label}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[14px] ${
              active ? 'bg-neutral-900/[0.06] font-medium text-neutral-900' : 'text-neutral-600'
            }`}
          >
            <Icon />
            {label}
          </span>
        ))}
      </nav>
      <div className="mt-auto flex items-center gap-1">
        <span className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2.5 py-2">
          <span className="grid h-5 w-4 shrink-0 place-items-center">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium">Assistant on</span>
            <span className="block truncate text-xs text-neutral-500">+52 55 5555 0142</span>
          </span>
        </span>
        <span className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500">
          <LogoutIcon />
        </span>
      </div>
    </aside>
  );
}

function SearchBox({ frame }: { frame: CrmFrame }): JSX.Element {
  const focused = frame.focus === 'search';
  return (
    <span
      data-target="search"
      className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 ${focused ? 'text-neutral-600' : 'text-neutral-400'}`}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" strokeLinecap="round" />
      </svg>
      {frame.search === '' && !focused ? (
        <span className="text-[13px]">Search by name, phone, RFC, VIN, plates or policy</span>
      ) : (
        <span className="text-[13px] text-neutral-900">
          {frame.search}
          {focused ? (
            <span className="caret ml-px inline-block h-[14px] w-px translate-y-[2px] bg-neutral-900" />
          ) : null}
        </span>
      )}
    </span>
  );
}

function Row({ client, frame }: { client: DemoClient; frame: CrmFrame }): JSX.Element {
  const isSofia = client.id === SOFIA.id;
  const tint =
    isSofia && frame.fresh ? 'bg-emerald-50' : isSofia && frame.panel ? 'bg-neutral-50' : '';
  return (
    <div
      data-target={isSofia ? 'row' : undefined}
      className={`${GRID} items-center border-b border-neutral-100 text-[14px] transition-colors duration-1000 ${tint} ${isSofia ? 'scrim-in' : ''}`}
    >
      <span className="flex min-w-0 items-center gap-3 py-2.5 pr-4 pl-5">
        <Avatar name={client.name} fallback={client.phone} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-neutral-900">{client.name}</span>
          <span className="block truncate text-xs text-neutral-500">{client.phone}</span>
        </span>
      </span>
      <span className="px-4">
        <StagePill stage={isSofia ? frame.stage : client.stage} />
      </span>
      <span className="truncate px-4 text-neutral-600">{client.type}</span>
      <span className="truncate px-4 text-neutral-600">{client.lines}</span>
      <span className="pr-5 pl-4 text-neutral-500 tabular-nums">{client.last}</span>
    </div>
  );
}

export function ClientsList({ frame }: { frame: CrmFrame }): JSX.Element {
  const query = frame.search.toLowerCase();
  const clients = [...(frame.arrived ? [SOFIA] : []), ...OTHER_CLIENTS].filter((client) =>
    client.name.toLowerCase().includes(query),
  );
  return (
    <div className="m-2 ml-0 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
      <h1 className="px-5 pt-5 text-[22px] font-semibold">Clients</h1>
      <nav className="flex gap-5 border-b border-neutral-200/80 px-5">
        {TABS.map((tab, index) => (
          <span
            key={tab}
            className={`-mb-px border-b-2 py-3 text-[14px] ${
              index === 0
                ? 'border-neutral-900 font-medium text-neutral-900'
                : 'border-transparent text-neutral-500'
            }`}
          >
            {tab}
          </span>
        ))}
      </nav>
      <div className="flex items-center gap-2 border-b border-neutral-200/80 px-5 py-2">
        <span className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-neutral-700">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          Filters
        </span>
        <SearchBox frame={frame} />
      </div>
      <div className={`${GRID} border-b border-neutral-200/80`}>
        {COLUMNS.map((label, index) => (
          <span
            key={label}
            className={`label-caps whitespace-nowrap py-2.5 font-medium text-neutral-400 ${index === 0 ? 'pr-4 pl-5' : 'px-4'}`}
          >
            {label}
          </span>
        ))}
      </div>
      {clients.map((client) => (
        <Row key={client.id} client={client} frame={frame} />
      ))}
    </div>
  );
}
