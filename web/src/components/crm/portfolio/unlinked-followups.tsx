'use client';

// Follow-ups of a client that belong to no policy (e.g. a bot conversation), below the policies.
import type { JSX } from 'react';
import type { FollowupStatusPatch, QueueEntry } from '../attention-v2/helpers';
import { PolicyFollowupItem } from './policy-followup-control';

export function UnlinkedFollowupsSection(props: {
  readonly entries: readonly QueueEntry[];
  readonly contactId: string;
  readonly agentId?: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
  readonly onOpenWhatsApp?: (() => void) | undefined;
}): JSX.Element | null {
  if (props.entries.length === 0) return null;
  return (
    <section className="space-y-2 pt-2">
      <h3 className="label-caps font-medium text-neutral-400">Seguimientos sin póliza</h3>
      <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200/80 bg-white">
        {props.entries.map((entry) => (
          <div key={entry.item.itemKey} className="space-y-1.5 px-3.5 py-2.5">
            <PolicyFollowupItem
              entry={entry}
              fallbackContactId={props.contactId}
              showReason
              agentId={props.agentId}
              onFollowupChange={props.onFollowupChange}
            />
            {entry.item.category === 'bot' && props.onOpenWhatsApp !== undefined ? (
              <button
                type="button"
                onClick={props.onOpenWhatsApp}
                className="text-xs font-medium text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900"
              >
                Abrir conversación de WhatsApp
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
