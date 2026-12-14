// Renders a message where *text* is emphasized (file and report names).
import type { JSX } from 'react';

export function RichLine({ text }: { readonly text: string }): JSX.Element {
  const parts = text.split('*');
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <em key={`${String(index)}:${part}`} className="font-medium not-italic text-neutral-900">
            {part}
          </em>
        ) : (
          part
        ),
      )}
    </>
  );
}
