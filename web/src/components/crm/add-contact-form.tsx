"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createContact } from "@/app/actions/crm";
import { Button, ErrorText, Field } from "@/components/ui";

/** Manual entry of a client. On success it opens the new client's page. */
export function AddContactForm() {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "");
    const phone = String(form.get("phone") ?? "");
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await createContact({ name, phone });
        if (!result.ok) setError(result.error);
        else if (result.data) router.push(`/clientes/${result.data.id}`);
      } catch (err) {
        console.error("createContact", err);
        setError("No se pudo guardar. Revisa tu conexión.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 pt-3">
      <Field label="Nombre" name="name" autoComplete="off" required maxLength={100} />
      <Field
        label="Teléfono (10 dígitos)"
        name="phone"
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        required
        pattern="[0-9]{10}"
        maxLength={10}
        title="10 dígitos, sin espacios"
      />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando..." : "Guardar cliente"}
      </Button>
    </form>
  );
}
