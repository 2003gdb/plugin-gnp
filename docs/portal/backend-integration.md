# Entrega del portal integrado con el backend

Este documento describe el paquete preparado para `develop` de `2003gdb/plugin-gnp`. El estado de la rama en GitHub acredita su publicación. Su fuente es [`insurance-agent-platform@5468c2f`](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1); el runtime de integración
verificado en origen es `0045f8c`. El diseño de Carlos procede de `98a4a936` y la integración anterior
`911e599` conserva su historia. La adaptación de layout, dependencias y tooling necesita su propio
recibo; no hereda automáticamente las pruebas del monorepo.

Erick confirmó que durante esta etapa pruebas y producción comparten el mismo entorno. Codex
publica esta entrega en `main`; el frontend usa Vercel Production en
`https://insurance-ten-delta.vercel.app`, el backend `https://project-sqaqs.vercel.app` y el proyecto
Supabase Insurance `hahvcgmgtlkdwtbvqdvu`. No se exige otro proyecto ni una base separada.

Supabase y backend ya están actualizados y comprobados con 184 controles autenticados. Codex
recuperó las claves y preparó un archivo privado con las siete variables del frontend. Carlos
únicamente importa ese archivo en Production y publica el build en su Vercel, donde la cuenta
conectada de Codex no tiene edición. El worker permanente conserva su pendiente real; esto no
impide publicar la interfaz y validar en el mismo entorno.

La conexión real de WhatsApp puede comprobarse en este dominio. El botón actual solicita
aprovisionar un número en Kapso; esa operación conserva su decisión de gasto. La conexión por
sí sola no acredita procesamiento ni entrega del worker.

## Qué contiene y qué queda fuera

`web/` incluye la interfaz, diez migraciones del esquema anterior del portal, tipos generados y
workspaces npm locales en `packages/contracts` y `packages/spec`. Las 20 fuentes TypeScript de
runtime de esos paquetes se conservan desde la fuente canónica; los cambios de empaquetado se deben
identificar por separado.

No incluye `apps/server`, el motor, el worker ni el aplicador de historia SQL del backend. Ejecutar
`npm ci` y compilar el portal no instala roles, vistas, Auth hook, provisión de números ni proveedores.
La aplicación deja bloqueadas las operaciones que no tienen sesión o configuración suficiente;
no completa esas dependencias mediante SimpleBot ni mediante una clave de servicio en el navegador.

## Prerrequisitos del entorno compuesto

| Componente | Condición necesaria |
| --- | --- |
| Supabase | La agenda `public` y el motor deben corresponder al mismo proyecto/issuer; conservar RLS y permisos acotados |
| SQL del backend | El corte canónico tiene 46 migraciones: 26 `engine`, 15 `portal_api` y 5 `supabase`, más `roles.sql`; se preparan por sus mecanismos y propietarios separados |
| Data API | Exponer `portal_api` junto con `public` y los schemas existentes; no exponer `engine` ni el schema privado de recibos |
| Auth | Instalar y configurar el hook que emite `tenant_id` y `app_role`; el portal verifica claims y requiere una sesión `aal2` |
| Propietario | Las escrituras administrativas y los vínculos explícitos exigen `agent_owner`; los vínculos siguen exigiendo MFA aunque el interruptor interno relaje otras lecturas |
| Backend HTTP | Catálogo y acciones del mismo contrato/spec que la interfaz; validar JWT del mismo Supabase y las reglas del motor |
| Worker/outbox | Procesar las acciones y entregas pendientes con la misma spec/codec; un 202 no prueba aplicación ni entrega de WhatsApp |

Las migraciones, roles y procedimientos del servidor están fijados en el
[paquete canónico](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1/apps/server/supabase) y en la
[guía de liberación](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/docs/00-planning/conversational-delivery/frontend-backend-release.md).
Los sets `engine` y `portal_api` se aplican como `engine_migrator`; el set privilegiado `supabase` y la
preparación administrativa de roles corresponden a `postgres`. La historia web se mantiene aparte.
Copiar esos SQL a `web/supabase/migrations` mezclaría historiales y propietarios; no es este paquete.

Codex ya comprobó el hook de acceso, TOTP y `portal_api` en Insurance, y aplicó las 31 migraciones
que faltaban mediante los mecanismos canónicos. Los historiales resultantes son 41 engine/portal,
cinco privilegiadas y diez web. La configuración de Auth retorna al dominio de producción. Estas
operaciones de Supabase no forman parte de las tareas que Carlos debe realizar en Vercel.

## Configuración del portal

Los nombres y comentarios operativos están en [`web/.env.example`](../../web/.env.example). Los valores
privados quedan fuera de Git.

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Proyecto Supabase usado por Auth y las lecturas del portal |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable; las lecturas se realizan con JWT del usuario y RLS |
| `APP_URL` | Origen público del portal para sus flujos de autenticación/conexión |
| `SUPABASE_SECRET_KEY` | Solo servidor para las rutas administrativas que la necesitan; nunca se entrega al navegador ni sustituye la sesión del motor |
| `PORTAL_BACKEND_URL` | Origen HTTPS del backend, sin ruta, credenciales, query ni fragmento; en local se admite HTTP con `127.0.0.1` |
| `PORTAL_BACKEND_BYPASS_SECRET` | Bypass opcional de protección de Vercel, solo servidor |
| `KAPSO_WEBHOOK_SECRET` | Secreto compartido con el receptor central cuando se usa el relay firmado |

Las lecturas de casos usan las vistas de Supabase con `Accept-Profile: portal_api`. El catálogo usa
`GET /portal/v1/capture-fields`; las solicitudes usan `POST /portal/v1/actions`. El portal conserva
`action_id`, sujeto y versión esperada. `pending` significa en cola; `done` no prueba por sí solo una
entrega del proveedor. Tras un resultado incierto se consulta o reintenta la misma solicitud, no una
nueva con otro identificador.

## Autoridad de los campos

Resumen de la [matriz canónica](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/docs/00-planning/conversational-delivery/frontend-integration-execution.md#matriz-de-autoridad-de-los-campos-del-frontend):

| Campo visible | Autoridad y tratamiento |
| --- | --- |
| `contacts.name` | Alias de agenda editable; no sustituye el nombre legal de una persona |
| `client_type` | Relación comercial editable; no acredita venta ni etapa del caso |
| `lines` | Ramos de interés editables; no habilitan perfiles ni suficiencia para cotizar |
| `next_contact_on` | Fecha manual editable; no programa mensajes ni temporizadores |
| `contacts.stage` | Etapa anterior de solo lectura; cada caso muestra su `crm_stage` del motor |
| `rfc`, `vin`, `plates` | Valores históricos de solo lectura; no se asignan automáticamente a persona o vehículo |
| `policy_number`, `policy_start_on`, `coverage` | Literales históricos de solo lectura; no son una oferta, vigencia deseada ni póliza canónica |
| `contacts.data.*` | JSON anterior con origen; no completa automáticamente hechos ni identidades |
| `last_contact_at` | Última comunicación de la agenda anterior; separada del historial del motor |
| `bot_paused`, `agents.bot_enabled` | Controles anteriores retirados; tomar/devolver/enviar y encendido general usan acciones del motor |
| Teléfono / `wa_id` | Identificador del canal; no elige persona, rol, caso o póliza por coincidencia |
| Captura del motor | Catálogo, sujeto explícito, fuente, estado y versión; corrección o retiro con historia |

Solo los cuatro primeros campos se autoguardan en `public.contacts`, con propietario, MFA, lista
cerrada de servidor y comparación de `updated_at`. Un conflicto conserva el borrador y obliga a
recargar y revisar. La ficha puede vincularse a varios casos mediante selección explícita; el vínculo
no importa valores ni fusiona identidades. Vacío no significa desconocido ni «no aplica».

## Migraciones y comprobaciones

El [protocolo SQL local](../../web/supabase/README.md) distingue base nueva, las dos historias existentes
y adopción. Conservar nombres, bytes y SHA-256 del manifiesto; no sobrescribir una migración aplicada
ni fabricar versiones ejecutadas con `migration repair`. El aplicador canónico acepta únicamente
loopback y no se incluye en esta copia web. Una actualización remota necesita su propio plan autorizado.

Desde `web/`, las comprobaciones de la adaptación son:

```bash
npm ci
npm test
npm run typecheck
npm run lint
npm run build
```

El [recibo standalone](integration-verification.json) acredita instalación limpia, formato, lint,
tipos, 303 pruebas en 42 archivos, build y siete rutas HTTP del build. Conserva el aviso previo de
longitud de `ProfileStep` y explicita la sustitución de Inter por Arial en ese ensayo. La auditoría
de dependencias de producción informa cero vulnerabilidades. No se repitieron las pruebas de
Auth/SQL/worker/navegador del origen porque sus fuentes funcionales permanecen idénticas. La
[evidencia de integración de origen](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/docs/00-planning/conversational-delivery/frontend-integration-verification.json)
identifica sus propias versiones y límites; no acredita estas ejecuciones, una base remota, calidad
del modelo ni WhatsApp real. Una prueba del portal con backend requiere además usuarios sintéticos,
MFA, aislamiento entre agentes, conflicto de revisión y acción/recibo conservados al cambiar pestaña.

## Circuitos anteriores y operación futura

`GET/POST /api/simulador` y `POST /api/jotform/message` responden 410. `/probar` dirige a expedientes;
no ejecuta un segundo bot. `/api/kapso/webhook` verifica HMAC sobre bytes crudos y solo admite el sobre
Meta; el formato nativo de Kapso no se traduce. Reenvía al receptor central y no confirma recepción
antes que este. Configuración ausente o transporte fallido no activa un fallback.

La conexión del número y su webhook de salud son distintos del receptor central. Conectar o reconectar
comprueba el inventario de webhooks; no lo configura por su cuenta. Coordinar receptor, formato,
secreto, tenant/número, worker y validación operativa es un trabajo separado. Los documentos anteriores
de Kapso y Jotform se conservan como historia, no como instrucciones actuales para activar clientes.

P-38/importación, modelo, perfiles, legal y activación conservan los pendientes del
[plan general canónico](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/docs/00-planning/conversational-delivery/README.md). Nada de este paquete
los da por aceptados ni autoriza nuevos gastos o contacto con clientes.
