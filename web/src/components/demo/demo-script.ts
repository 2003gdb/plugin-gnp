// The /demo animation: one made-up WhatsApp chat that walks through the whole flow.
// Customer writes first → assistant introduces itself and asks for consent → asks only what is missing →
// registration card photo → summary to confirm → hands over to the agent → the agent sends the quote.
// Names are fictional. The assistant never quotes prices: the agent does.

export type Sender = 'customer' | 'assistant' | 'agent';

interface BaseMessage {
  readonly from: Sender;
  readonly time: string;
}

/** `*bold*` and `[link]` follow WhatsApp-style markup. `tapped` = sent by pressing a button of the message before. */
export interface TextMessage extends BaseMessage {
  readonly kind: 'text';
  readonly text: string;
  readonly buttons?: readonly string[];
  readonly tapped?: boolean;
}

export interface ImageMessage extends BaseMessage {
  readonly kind: 'image';
}

export interface DocumentMessage extends BaseMessage {
  readonly kind: 'document';
  readonly name: string;
  readonly detail: string;
}

export type DemoMessage = TextMessage | ImageMessage | DocumentMessage;

export const DEMO_AGENT = { name: 'Daniel Ortiz Insurance', initials: 'DO' } as const;

export const DEMO_MESSAGES: readonly DemoMessage[] = [
  {
    kind: 'text',
    from: 'customer',
    time: '9:41',
    text: 'Hi! I need car insurance for my Mazda 🚗',
  },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:41',
    text: "Hi! I'm Daniel's virtual assistant 👋 I'll take a few details so Daniel can quote it for you.",
  },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:41',
    text: 'Before we start, please read our [privacy notice]. Shall we continue?',
    buttons: ["Yes, let's continue", 'No, thanks', 'Talk to Daniel'],
  },
  { kind: 'text', from: 'customer', time: '9:42', text: "Yes, let's continue", tapped: true },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:42',
    text: 'What year and version is it? Manual or automatic?',
  },
  {
    kind: 'text',
    from: 'customer',
    time: '9:42',
    text: "2020 Mazda 3 i Touring, automatic. Just personal use, I'm the only driver.",
  },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:42',
    text: 'Got it. Which ZIP code does it park in overnight? Garage or street?',
  },
  { kind: 'text', from: 'customer', time: '9:43', text: '03100, garage' },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:43',
    text: 'What coverage are you looking for?',
    buttons: ['Full coverage', 'Theft + liability', 'Liability only'],
  },
  { kind: 'text', from: 'customer', time: '9:43', text: 'Full coverage', tapped: true },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:43',
    text: 'Last thing: a photo of your vehicle registration card, please 📸',
  },
  { kind: 'image', from: 'customer', time: '9:44' },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:44',
    text: "Here's what I have:\n\n🚗 *2020 Mazda 3 i Touring*, automatic\n📍 ZIP 03100, garage\n👤 Personal use, one driver\n🛡️ Full coverage\n\nIs that right?",
    buttons: ["Yes, that's right", 'Change something'],
  },
  { kind: 'text', from: 'customer', time: '9:44', text: "Yes, that's right", tapped: true },
  {
    kind: 'text',
    from: 'assistant',
    time: '9:44',
    text: 'All set ✅ Daniel has everything to quote. He will send your options here.',
  },
  {
    kind: 'text',
    from: 'agent',
    time: '10:05',
    text: 'Hi Sofia, Daniel here 🙂 I compared 3 insurers for your Mazda:',
  },
  {
    kind: 'document',
    from: 'agent',
    time: '10:05',
    name: 'Mazda3_2020_quote.pdf',
    detail: '3 pages · PDF',
  },
  {
    kind: 'text',
    from: 'agent',
    time: '10:05',
    text: 'Option 2 gives you the best coverage for the price. Shall I issue it?',
  },
  { kind: 'text', from: 'customer', time: '10:07', text: "Option 2, let's do it 🙌" },
];
