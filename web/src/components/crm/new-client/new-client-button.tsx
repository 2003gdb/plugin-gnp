'use client';

// "+ Nuevo cliente" in the clients header. After saving, the new (or completed) client's card opens.
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { PlusIcon } from '../icons';
import { NewClientDialog } from './new-client-dialog';

export function NewClientButton(props: {
  viewAs: string | undefined;
  /** Where the client's card opens: the list page with ?cliente=<id>. */
  cardHref: (id: string) => string;
}): JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="press inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white"
        onClick={() => {
          setOpen(true);
        }}
      >
        <PlusIcon />
        Nuevo cliente
      </button>
      {open ? (
        <NewClientDialog
          viewAs={props.viewAs}
          onClose={() => {
            setOpen(false);
          }}
          onCreated={(id) => {
            setOpen(false);
            router.push(props.cardHref(id));
          }}
        />
      ) : null}
    </>
  );
}
