"use client";

import { useEffect } from "react";
import { Button, Card } from "@/components/ui";

/** Shared fallback for CRM error.tsx files. */
export function RouteError({ error, retry, title }: { error: unknown; retry: () => void; title: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card className="space-y-4 text-center">
      <p className="text-base font-medium">{title}</p>
      <p className="text-sm text-neutral-600">Revisa tu conexión e intenta de nuevo.</p>
      <Button onClick={() => retry()}>Intentar de nuevo</Button>
    </Card>
  );
}
