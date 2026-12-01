import Link from 'next/link';
import type { JSX } from 'react';
import type { ContactLinks } from '@/lib/crm/clients-data';
export function selectedLinkedCase(ids: readonly string[], choice: string): string {
  return ids.includes(choice) ? choice : '';
}
export function CasePicker({
  links,
  selected,
  onSelect,
}: {
  links: ContactLinks;
  selected: string;
  onSelect: (id: string) => void;
}): JSX.Element {
  return (
    <div className="space-y-3">
      {links.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {links.message}
        </p>
      )}
      {links.mfa ? (
        <Link href="/verificar" className="underline">
          Verificar segundo factor
        </Link>
      ) : null}
      <label className="block space-y-1 text-sm font-medium">
        Expediente vinculado
        <select
          className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3"
          value={selectedLinkedCase(links.ids, selected)}
          onChange={(event) => {
            onSelect(event.target.value);
          }}
        >
          <option value="">Elige un expediente</option>
          {links.ids.map((id) => (
            <option key={id} value={id}>
              Expediente {id}
            </option>
          ))}
        </select>
      </label>
      {links.ids.length === 0 && links.message === null ? (
        <p className="text-sm">
          Sin expedientes vinculados. Abre el expediente correspondiente en la lista y elige este
          contacto para asociarlos.
        </p>
      ) : null}
    </div>
  );
}
