// Made-up CRM content for the /demo/crm animation, in English. Sofia is the customer from the
// WhatsApp demo: she arrives with everything the assistant collected. Labels mirror the real portal.

export type DemoStage = 'new' | 'in_progress' | 'ready' | 'quoted' | 'closed';
export type DemoTone = 'blue' | 'violet' | 'amber' | 'green' | 'gray';

export const DEMO_STAGES: readonly { value: DemoStage; label: string; tone: DemoTone }[] = [
  { value: 'new', label: 'New', tone: 'blue' },
  { value: 'in_progress', label: 'In progress', tone: 'violet' },
  { value: 'ready', label: 'Ready to quote', tone: 'amber' },
  { value: 'quoted', label: 'Quoted', tone: 'green' },
  { value: 'closed', label: 'Closed', tone: 'gray' },
];

export interface DemoClient {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly stage: DemoStage;
  readonly type: string;
  readonly lines: string;
  readonly last: string;
}

export const SOFIA: DemoClient = {
  id: 'sofia',
  name: 'Sofia Martínez',
  phone: '+52 55 5555 0123',
  stage: 'ready',
  type: 'Prospect',
  lines: 'Auto',
  last: '9:44',
};

export const OTHER_CLIENTS: readonly DemoClient[] = [
  {
    id: 'carlos',
    name: 'Carlos Méndez',
    phone: '+52 55 5555 0187',
    stage: 'quoted',
    type: 'Client',
    lines: 'Auto, Life',
    last: 'Yesterday',
  },
  {
    id: 'ana',
    name: 'Ana Torres',
    phone: '+52 55 5555 0164',
    stage: 'ready',
    type: 'Prospect',
    lines: 'Auto',
    last: 'Mon',
  },
  {
    id: 'luis',
    name: 'Luis Herrera',
    phone: '+52 55 5555 0139',
    stage: 'in_progress',
    type: 'Prospect',
    lines: 'Home',
    last: 'Mon',
  },
  {
    id: 'maria',
    name: 'María Fernández',
    phone: '+52 55 5555 0171',
    stage: 'closed',
    type: 'Former client',
    lines: 'Auto, Health',
    last: 'Nov 24',
  },
  {
    id: 'jorge',
    name: 'Jorge Ramírez',
    phone: '+52 55 5555 0115',
    stage: 'new',
    type: 'Prospect',
    lines: 'Life',
    last: 'Nov 21',
  },
  {
    id: 'paola',
    name: 'Paola Ruiz',
    phone: '+52 55 5555 0158',
    stage: 'quoted',
    type: 'Client',
    lines: 'Health',
    last: 'Nov 19',
  },
];

/** What the assistant collected for Sofia, as the panel shows it. */
export const SOFIA_FACTS: readonly { label: string; value: string }[] = [
  { label: 'Vehicle', value: '2020 Mazda 3 i Touring, automatic' },
  { label: 'Use', value: 'Personal, one driver' },
  { label: 'Parked overnight', value: 'ZIP 03100, garage' },
  { label: 'Coverage', value: 'Full coverage' },
];

/** The end of Sofia's chat with the assistant, as the Conversation tab shows it. */
export const SOFIA_THREAD: readonly { from: 'customer' | 'assistant'; text: string }[] = [
  { from: 'assistant', text: 'Which ZIP code does it park in overnight? Garage or street?' },
  { from: 'customer', text: '03100, garage' },
  { from: 'assistant', text: 'What coverage are you looking for?' },
  { from: 'customer', text: 'Full coverage' },
  { from: 'assistant', text: 'Last thing: a photo of your vehicle registration card, please 📸' },
  { from: 'customer', text: '📷 Photo' },
  { from: 'assistant', text: "Here's what I have: 2020 Mazda 3 i Touring… Is that right?" },
  { from: 'customer', text: "Yes, that's right" },
  { from: 'assistant', text: 'All set ✅ Daniel has everything to quote.' },
];

export const DEMO_NOTE = 'Sent 3 options. Prefers option 2, call tomorrow.';
export const DEMO_SEARCH = 'Sofia';
