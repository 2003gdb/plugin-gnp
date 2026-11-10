"use client";

import { RouteError } from "@/components/crm/route-error";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} title="No se pudieron cargar tus clientes." />;
}
