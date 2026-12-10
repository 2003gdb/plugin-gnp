# Historia SQL del portal

## Piloto Solo CRM y observaciones de GNP

La adaptación de [#208](https://github.com/eamorales-ETE/insurance-agent-platform/pull/208)
conserva los 31 SQL del portal de Carlos e incorpora una sola migración
[`20261209160000_portal_gnp_observation_pilot.sql`](migrations/20261209160000_portal_gnp_observation_pilot.sql).
Su SHA-256 es `fbc07753b51ef3cfc2aadda3d1fe4f98af5c467942e1ded02043d99342225778`.
`20261209150000_confirm_contact_name_parts.sql` conserva su identificador y su propósito.
El manifiesto de abajo corresponde al prefijo histórico de diez SQL.

1. Integrar y verificar primero el [PR de acceso #4](https://github.com/2003gdb/plugin-gnp/pull/4).
   Comprobar lectura para el admin nombrado, escrituras de cartera según el rol y AAL2 para
   «ver como» y expedientes.
2. Contrastar el ledger del entorno objetivo con los 31 SQL del historial de Carlos, incluida
   `20261203035704_policy_finances` y la confirmación de nombres en `20261209150000`.
   Verificar que `20261209160000` esté libre. Ensayar la actualización en una copia local con
   datos sintéticos y comprobar que `supabase migration up --local` aplica solo el piloto.
3. Coordinar con Carlos la aplicación de ese SQL antes de activar el portal que lo usa.
   Verificar un único asiento nuevo en el ledger, el acceso de servicio a las RPC del piloto y
   la conservación del importador comercial, las pólizas y los recibos previos.
4. Verificar en el portal publicado que Solo CRM abre Clientes y Finanzas, que la vista previa de
   GNP deja la base sin cambios y que guardar, volver a cargar y retirar afectan solamente a las
   observaciones. Incluir casos de coincidencia única, ambigua y ausente.

Si se necesita revertir la aplicación, volver al artefacto de portal anterior preserva el SQL
aditivo y los lotes observados. Cualquier carga posterior con el importador comercial sigue su
flujo habitual. La reversión de la aplicación no retira ni confirma observaciones existentes.

## Confirmación de vigencias

La migración comercial
[`20261209170000_portal_policy_term_confirmations.sql`](migrations/20261209170000_portal_policy_term_confirmations.sql)
añade el historial de vigencias confirmadas y la RPC que registra la revisión desde la ficha de
Cotización. Se aplica después de `20261209160000` con el historial del portal de Carlos.

La consulta desde un expediente requiere la migración
`20261209170100_supabase_confirmed_policy_term.sql` y la ruta correspondiente del motor. Se
aplican y verifican por separado, después del SQL comercial. Usar el JWT de un agente propio con
AAL2 para comprobar la consulta y su invalidación después de cambiar la vigencia.

## Expediente de origen de una póliza

La migración [`20261209190000_portal_policy_case_links.sql`](migrations/20261209190000_portal_policy_case_links.sql)
registra el expediente de origen al confirmar la vigencia desde un expediente vinculado. La selección
es explícita y exige ser propietario con AAL2. La base comprueba que el contacto vinculado sea el
único contratante de la póliza. Una corrección o cancelación invalida la vigencia y conserva la
procedencia original. La revisión en Cotización sigue disponible sin expediente.

## Prefijo de reconciliación

Este paquete conserva diez migraciones web y su [manifiesto SHA-256](history-manifest.json), tomados de
[`insurance-agent-platform@5468c2f`](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1/apps/web/supabase). Las siete fuentes de Carlos `98a4a936` y
las siete de la integración anterior `911e599` comparten las primeras cinco: son nueve SQL originales
únicos, más una migración forward. No se renombran ni se editan archivos ya aplicados.

Respecto a las siete migraciones de Carlos, se transportan además:

- `20261125010000_crm_follow_up_baseline.sql`.
- `20261129110000_crm_search_baseline.sql`.
- `20261129160000_portal_history_reconciliation.sql`.

Las dos baselines verifican y adoptan columnas compatibles. La forward separa la retirada de
`agent_page`, la validación del trigger y las políticas de mensajes, y el backfill monotónico de último
contacto. Comprueba la relación contacto/agente y no concede acceso general a `public` a `engine_app`.
Los valores anteriores no se convierten en personas, vehículos, casos ni pólizas del motor.

## Base local nueva y base existente

En una pila local nueva y propia, las diez migraciones se aplican por orden. Desde `web/`, la Supabase
CLI 2.122.1 y Docker permiten iniciar esa pila con `npm run db:start`. Este arranque instala únicamente
el esquema web: no instala las 46 migraciones del servidor ni roles, hook de Auth o worker del motor.
No debe apuntarse este procedimiento a una base compartida o remota.

Una base existente necesita revisar primero su historia y los objetos reales:

| Historia existente | Tratamiento definido en el protocolo canónico |
| --- | --- |
| Siete SQL de Carlos | Ejecutar las dos baselines verificadoras y la forward tras preflight |
| Siete SQL de la integración anterior | Validar columnas, adoptar los dos SQL solapados de Carlos y ejecutar la forward |
| Historia parcial, desconocida o incompatible | Detenerse para revisión; no reparar ni sobrescribir automáticamente |

**No usar `supabase db push` como actualización universal ni `migration repair` para declarar ejecutado
SQL que solo se adoptó.** La baseline de seguimiento tiene fecha anterior a la última migración de
Carlos. La actualización debe reconocer esa historia y conservar su ledger, sus objetos y sus datos.

El [protocolo completo](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/apps/web/supabase/README.md) y el
[aplicador canónico](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/apps/server/tools/portal-schema/reconcile-history.ts) viven en el repositorio
del backend. El aplicador y sus dependencias no están incluidos en esta entrega web. Sus opciones
`--plan-local` y `--apply-local` aceptan solo loopback; el plan ejecuta DDL y locks dentro de una
transacción con ROLLBACK. No es una consulta de solo lectura ni un mecanismo remoto de liberación.
No se presentan comandos con rutas `apps/server/...` como si existieran aquí.

El protocolo registra solo SQL realmente ejecutado en `supabase_migrations.schema_migrations`.
La adopción compatible se acredita aparte en `portal_migration_history.receipts`, privado de
`postgres`. Un recibo nuevo no inventa un checksum de una ejecución histórica que no lo conservaba.

## Tipos y límites de la pila web

Los tipos de [`src/types/database.ts`](../src/types/database.ts) proceden de dos generaciones idénticas
con Supabase CLI 2.122.1 sobre las diez migraciones. Su SHA-256 de origen es
`ce99bbfbf8428a28c2c5a3fa72b35bab7ff1cd67f5ec474c4cae14ea077a61c5`.

Después de preparar una pila local propia, desde `web/`:

```bash
npm run db:types
# Equivale a:
supabase gen types typescript --local --schema public,graphql_public > src/types/database.ts
```

El alcance explícito `public,graphql_public` conserva este contrato de tipos aunque la API también
exponga `portal_api`. Los tipos se regeneran contra el esquema real y se comparan; no se editan para
aparentar una generación. La evidencia histórica de origen no sustituye comprobar la adaptación.

La configuración web incluye `portal_api` como schema expuesto, pero esa lista no lo crea ni concede
permisos. El hook de Auth permanece comentado porque su función no existe al arrancar solo web; el
TOTP y los roles del motor requieren su preparación separada. No se mezclan las migraciones del
servidor en `web/supabase/migrations` ni se expone `engine` en la Data API.

Los pasos para un entorno compuesto están en la [guía de integración](../../docs/portal/backend-integration.md).
Esta entrega a `develop` no aplica SQL remoto ni acredita configuración o despliegue para clientes.
