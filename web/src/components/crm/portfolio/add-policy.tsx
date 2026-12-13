'use client';

// "+ Póliza" on the client card: the same dialog as a new client, for this client only. It starts
// with the photo of the policy (read on the device) and offers "Llenar a mano" for the rest.
import { useState, type JSX } from 'react';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { Button } from '../controls/button';
import { PlusIcon } from '../icons';
import { NewClientDialog } from '../new-client/new-client-dialog';

export function AddPolicy(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        icon={<PlusIcon />}
        onClick={() => {
          setOpen(true);
        }}
      >
        Póliza
      </Button>
      {open ? (
        <NewClientDialog
          viewAs={props.agentId}
          portfolio={props.portfolio}
          policyOnly
          onClose={() => {
            setOpen(false);
          }}
          onCreated={() => {
            setOpen(false);
            props.onDone();
          }}
        />
      ) : null}
    </>
  );
}
