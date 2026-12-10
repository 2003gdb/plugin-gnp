// One WhatsApp history per client: every bot conversation of the client, joined in date order, with a
// thin divider where a new conversation starts (owner, 2026-12-10). Pure: no I/O.
import type {
  ConversationMessageRow,
  ConversationStatusRow,
} from '@insurance-agent-platform/contracts';

export interface ClientConversation {
  readonly status: ConversationStatusRow;
  readonly messages: readonly ConversationMessageRow[];
}

export type TimelineItem =
  | { readonly kind: 'divider'; readonly key: string; readonly at: string }
  | { readonly kind: 'message'; readonly key: string; readonly message: ConversationMessageRow };

const time = (iso: string): number => Date.parse(iso);

const firstAt = (c: ClientConversation): string =>
  c.messages.reduce(
    (min, m) => (time(m.created_at) < time(min) ? m.created_at : min),
    c.messages[0]?.created_at ?? c.status.updated_at,
  );

/** Oldest conversation first; inside one, messages by time. A divider opens every later conversation. */
export function buildTimeline(conversations: readonly ClientConversation[]): TimelineItem[] {
  const ordered = [...conversations]
    .filter((c) => c.messages.length > 0)
    .sort((a, b) => time(firstAt(a)) - time(firstAt(b)));
  return ordered.flatMap((c, index) => {
    const messages = [...c.messages]
      .sort((a, b) => time(a.created_at) - time(b.created_at))
      .map((message): TimelineItem => ({ kind: 'message', key: message.message_id, message }));
    if (index === 0) return messages;
    const at = firstAt(c);
    return [{ kind: 'divider', key: `divider:${c.status.conversation_id}`, at }, ...messages];
  });
}

/** The conversation pausing and replying act on: the one with the newest activity. */
export function currentConversation(
  conversations: readonly ClientConversation[],
): ClientConversation | null {
  const lastAt = (c: ClientConversation): string =>
    c.messages.reduce(
      (max, m) => (time(m.created_at) > time(max) ? m.created_at : max),
      c.status.updated_at,
    );
  return [...conversations].sort((a, b) => time(lastAt(b)) - time(lastAt(a)))[0] ?? null;
}
