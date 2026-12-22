# Portal de los agentes (`web/`)

> **Estado de esta entrega:** entrega dirigida a `develop`; su estado en GitHub acredita la publicación. La fuente es
> [`insurance-agent-platform@5468c2f`](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1), con runtime de integración `0045f8c`.
> La [guía actual de integración](backend-integration.md) describe qué incluye el paquete, qué debe
> preparar el backend y qué puede editar cada campo. Carlos revisará y hará el PR `develop` → `main`;
> despliegue, SQL y coordinación remota se tratan aparte.
>
> El cuerpo técnico y el registro de decisiones que siguen se conservan como **historia del portal
> anterior**. Sus referencias a SimpleBot, simulador, Jotform y autoguardado de hechos no describen el
> circuito integrado actual. Su objetivo de producto se conserva sin reescribirlo desde el código.

> El portal vivió del 2026-11-12 al 2026-11-19 en `apps/web` del repositorio de Erick
> (`insurance-agent-platform`, rama `feat/web-portal`) y volvió a este repositorio el 2026-11-19. Estos
> documentos se escribieron allá; las menciones a ADR, `P-xx`, `spec/`, `apps/server` y `packages/` son de
> ese repositorio. El objetivo de producto del portal, con las palabras de su dueño, está en
> `../.claude/skills/product-goal/SKILL.md` (raíz del workspace, fuera de este repo).

| Archivo | Contiene |
|---|---|
| [`backend-integration.md`](backend-integration.md) | Estado actual de la entrega, dependencias externas, configuración y autoridad de los campos |
| Este README | Historia del portal anterior y registro de decisiones preservado |
| [`kapso.md`](kapso.md) | Cómo se conecta el WhatsApp de cada agente con Kapso, las llamadas a su API y lo que falta probar |
| [`jotform.md`](jotform.md) | Prueba: un agente de Jotform tiene el número de WhatsApp y el bot del portal contesta a través de él |
| [`connection-attempts.md`](connection-attempts.md) | Qué pasó en cada intento real de conectar un número: 2 intentos, 0 conexiones |
| [`connection-options.md`](connection-options.md) | Caminos posibles para conectar WhatsApp, comparados. Ninguno elegido |
| [`carriers/subir-reportes.md`](carriers/subir-reportes.md) | Qué reportes sube el agente y cada cuándo (Quálitas y GNP), para explicarlo rápido (2026-12-14) |
| [`carriers/gnp.md`](carriers/gnp.md) | GNP: solo deja bajar el último mes; pagados y cancelados se suben cada mes o se pierden; recibo pagado por adelantado y «Pago por confirmar» (2026-12-14) |
| [`carriers/qualitas.md`](carriers/qualitas.md) | Portal de Quálitas: qué reportes exportar, sus columnas y trampas al leerlos (2026-12-13) |
| [`carriers/latino.md`](carriers/latino.md) | Portal de Latino: menú revisado; sin datos todavía (agente nuevo) |
| [`multi-carrier-import-plan.md`](multi-carrier-import-plan.md) | Plan: una sola carga que reconoce GNP o Quálitas y actualiza el CRM |
| [GNP (otro repo)](https://github.com/eamorales-ETE/insurance-agent-platform/blob/main/docs/01-architecture/portal/gnp-intermediarios.md) | Portal de GNP: los 4 archivos que se usan |
| [`../AGENT-ONBOARDING.md`](../AGENT-ONBOARDING.md) | Agentes sin empresa en Meta, sitio web ni app de WhatsApp Business (la conexión fallida de César, 2026-11-12) |

Mapa de fallas con cada problema conocido y su arreglo: https://claude.ai/artifact/YFY8rCgsdX7YYNZN2GRZkk
(privado, cuenta del dueño).

## Histórico: qué hacía el portal anterior

- **Alta del agente** con correo y contraseña (Supabase Auth), y un onboarding de cuatro pasos: nombre y
  si es agente o corredor, guía de Facebook, conectar WhatsApp y probar el bot.
- **Conexión de WhatsApp** con Kapso y un número dedicado: el número es solo del asistente y el agente
  responde desde el portal (decisión del dueño del 2026-11-17; antes, coexistencia). Sin `KAPSO_API_KEY`
  el portal corre en modo de prueba y finge la conexión.
- **CRM**: tabla de clientes con filtros por etapa y tipo de cliente; ramo, póliza, fecha de inicio,
  coberturas, último y próximo contacto. La conversación de cada uno, responder desde el portal, editar
  los datos y pausar el asistente para un cliente. Todo se guarda solo, 1 s después de cada cambio.
- **`/probar`**: un chat para probar el bot sin WhatsApp, con el mismo pipeline que WhatsApp.
- **Varios agentes** desde el principio: cada uno con su número y sus datos, separados por RLS.

No tiene todavía: importar Excel, LLM, Realtime, bandeja de avisos ni registro de propuestas.

## Histórico: circuito anterior de mensajes

```
Cliente escribe en WhatsApp
  -> Kapso  POST /api/kapso/webhook   (firma HMAC SHA-256 en X-Webhook-Signature)
  -> handleInbound (src/lib/inbox)    descarta duplicados, guarda contacto y mensaje
  -> bot de prueba (src/lib/bot)      SimpleBot: nombre, auto, año y código postal
  -> Kapso  envía la respuesta        desde el número del agente
El agente escribe desde la app o el portal
  -> el bot sigue contestando; solo calla si el agente lo pausó en la ficha del cliente
```

Esto es provisional. La propuesta del 2026-11-11 es que el webhook de Kapso lo reciba `apps/server`, con
el motor de `packages/engine`, la cola y el outbox de los ADR 0005 y 0006; el portal se queda con la
conexión del número y con las lecturas y acciones del contrato con el portal
(`docs/01-architecture/portal-integration/README.md` de ese repositorio). Mientras tanto el webhook usa la clave
secreta de Supabase (`src/lib/supabase/admin.ts`) y siempre filtra por agente.

## Histórico: esquema del portal anterior

Supabase, esquema `public`, migraciones en `web/supabase/migrations/` (Supabase CLI). Cuatro tablas,
todas con RLS por `agent_id = auth.uid()`:

| Tabla | Para qué |
|---|---|
| `agents` | Un agente por usuario de Supabase Auth: nombre, agente o corredor (`agent_type`), paso del onboarding, bot encendido. `slug` enruta el puente de Jotform; `description`, `public_email` y `city` quedaron de la página pública quitada |
| `whatsapp_connections` | El número de cada agente: proveedor, estado, `phone_number_id` (enruta el webhook) |
| `contacts` | Clientes del CRM: tipo de cliente, etapa, ramos, póliza, fechas, coberturas, datos que recogió el bot, asistente pausado (`bot_paused`) |
| `messages` | Historial: quién lo mandó, texto, id del proveedor para descartar duplicados, estado del envío |

Ninguna tabla ni función está abierta a `anon`.

## Registro de decisiones

Decisiones técnicas del portal: las que se tomaron en `plugin-gnp`, antes del traslado, y las
posteriores. «Dueño» es Carlos.

| Fecha | Decisión | Por qué | Quién |
|---|---|---|---|
| 2026-11-05 | Portal web en Next.js | El dueño lo pidió | Dueño |
| 2026-11-09 | App nueva desde cero; el CRM con SQLite, la extensión y los ejemplos se borraron | El producto pasó a ser un portal para un bot de WhatsApp | Dueño |
| 2026-11-09 | Supabase para base y login, Vercel para hosting | El dueño los configura | Dueño |
| 2026-11-09 | Login con correo y contraseña hoy; Google y código por correo después | «por hoy» correo y contraseña | Dueño |
| 2026-11-09 | WhatsApp con Kapso (Solution Partner de Meta) y coexistencia | El agente sigue usando la app en el mismo número; no hace falta ser Tech Provider para empezar; Kapso puede pagar a Meta | Dueño |
| 2026-11-09 | El bot de prueba vive en el portal (`src/lib/bot`) detrás de la interfaz `BotEngine` | Se cambia por el bot real tocando un archivo | Dueño |
| 2026-11-09 | Un solo pipeline (`handleInbound`) para el chat de prueba y el webhook de Kapso | Lo que se prueba en el portal es lo que corre en WhatsApp | Claude |
| 2026-11-09 | Modo de prueba cuando `KAPSO_API_KEY` está vacía | Todo el flujo se puede probar antes de conectar Kapso | Claude |
| 2026-11-09 | RLS en cada tabla; los webhooks usan la clave secreta y siempre filtran por agente | Muchos agentes comparten una base | Claude |
| 2026-11-09 | `cacheComponents` apagado | Casi todas las páginas leen la cookie de sesión | Claude |
| 2026-11-09 | Supabase local en los puertos 553xx | Los 543xx los usa otro proyecto local | Claude |
| 2026-11-11 | El paso del bot se guarda con un bloqueo optimista (`contacts.bot_version`) y se deshace si su respuesta no salió | Dos mensajes seguidos no deben pisarse; una respuesta fallida no debe adelantar al bot | Claude |
| 2026-11-11 | Un envío fallido queda en la conversación como `messages.status = 'failed'`, con el motivo en español | El webhook responde a Kapso antes de enviar, así que un fallo no se vería | Claude |
| 2026-11-11 | Fotos, audios y stickers se guardan como notas y no llegan al bot; `history_sync` y reacciones se ignoran | El texto de un archivo se guardaba como respuesta; los chats viejos importados no se deben contestar | Claude |
| 2026-11-11 | Salud del número por el webhook de proyecto de Kapso y una consulta en vivo en Ajustes | Los números con coexistencia se caen (14 días sin abrir la app, teléfono nuevo) | Claude |
| 2026-11-12 | Traslado a `apps/web` del monorepo de Erick, bajo sus estándares de código | ADR 0011 del repositorio de Erick (`insurance-agent-platform`), propuesta | Dueño; decide Erick |
| 2026-11-12 | El alta del número usa `meta_billing_mode: "customer_managed"`: cada agente paga a Meta. Reemplaza «Kapso puede pagar a Meta» del 2026-11-09 | Con `partner_managed` el número queda atado a la línea de crédito de Kapso y salir de Kapso exige una WABA nueva (ADR 0009 del repositorio de Erick (`insurance-agent-platform`)). Ningún número real se había conectado | Erick, en la revisión del PR #49 |
| 2026-11-17 | Cada agente conserva su propio portfolio de Meta y conecta un número dedicado. Reemplaza la coexistencia del 2026-11-09 | La conexión real del 2026-11-12 falló en la ventana de Meta: el portfolio nuevo quedó restringido hasta verificar la empresa, y la coexistencia no intervino. Kapso recomienda el número dedicado para producción. Meter los números de todos los agentes en un portfolio nuestro se descartó: admite 2 números sin verificar y 20 verificado, y comparte límite y sanciones (Meta, `phone-numbers` y `messaging-limits`, leídos el 2026-11-17). Adelanta `P-24` | Dueño |
| 2026-11-17 | El portal crea una página pública por agente en `/agente/<slug>`, durante el onboarding | El alta de Meta pide un sitio web del negocio, y sin él la cuenta no puede enviar hasta verificarse (Meta, «Website field optional», actualizada el 2026-05-21). La mayoría de los agentes no tiene sitio web. No está comprobado que Meta acepte una página generada | Dueño |
| 2026-11-17 | La página del agente es pública e indexable | El dueño quiere que le sirva al agente ante sus clientes. Contradice «sin contenido público indexable» del perfil del proyecto (`CLAUDE.md` de ese repositorio) y el alcance; pendiente de que Erick lo acepte o lo cambie | Dueño; decide Erick |
| 2026-11-17 | La página se lee por la función `public.agent_page`, con `security definer`, y no con una política para `anon` ni con la clave secreta | `agents` guarda el correo de acceso y el paso del onboarding; la función expone solo los campos públicos | Claude |
| 2026-11-18 | El portal en producción pasó a una segunda cuenta de Kapso (`KAPSO_API_KEY`), en plan Free | Probar una conexión con portfolio nuevo y número de Kapso de punta a punta; cada cuenta Free da un solo número. El número de la primera cuenta dejó de responder ([`kapso.md`](kapso.md), [`connection-attempts.md`](connection-attempts.md)) | Dueño |
| 2026-11-19 | El portal vuelve a `2003gdb/plugin-gnp` (`web/`) y Vercel lo despliega desde este repositorio. Reemplaza el traslado del 2026-11-12 | Tener una versión estable del portal en el repositorio del dueño, con despliegue automático | Dueño |
| 2026-11-19 | El enlace de conexión pide a Kapso un número de EE. UU. (`provision_phone_number`), y el portal pasó a una tercera cuenta de Kapso en plan Free | Las dos conexiones que funcionaban usaron un número de Kapso; la tercera cuenta dio otro número gratis para probar con Erick. Meta restringió su cuenta igual ([`connection-attempts.md`](connection-attempts.md), intento 5) | Dueño |
| 2026-11-20 | Puente con Jotform: `/api/jotform/message` recibe cada mensaje de un agente de Jotform y devuelve la respuesta del bot | Probar el bot con clientes reales mientras ningún agente puede conectar su número por Meta ([`jotform.md`](jotform.md)) | Dueño |
| 2026-11-22 | Con un número ya conectado, el onboarding salta la guía de Facebook y «Conectar», y Ajustes oculta «Reconectar» | César usará un número que Carlos conectó con su Facebook; esos botones lo mandarían a la ventana de Meta con su cuenta restringida | Dueño |
| 2026-11-23 | `/probar?datos=1` muestra junto al chat de prueba lo que se guarda: la fila del contacto, `contacts.data` y cada mensaje con su estado | Que el equipo vea qué anota el bot en cada paso. Solo por enlace: los agentes ven `/probar` como siempre | Dueño |
| 2026-11-23 | El onboarding pide solo nombre y si es agente o corredor (`agents.agent_type`). Se quitan la página pública `/agente/<slug>`, la función `agent_page` y las pantallas de descripción, correo público y ciudad. Las columnas `slug`, `description`, `public_email` y `city` se quedan | Pedido del dueño. `slug` aún enruta el puente de Jotform; borrar la función cierra la única lectura para `anon` | Dueño |
| 2026-11-23 | Clientes: `client_type` (prospecto, cliente, antiguo cliente) aparte de `stage`; ramos en `contacts.lines` con lista fija (Autos, Vida, Gastos médicos, Hogar, Daños, Otro); próximo contacto, póliza, fecha de inicio y coberturas en columnas. La etapa «Listo para cotizar» se llama «Pendiente de cotizar» | Pedido del dueño: un cliente actual puede estar contratando otra póliza. Lista fija para poder filtrar; se amplía con una migración | Dueño; lista de ramos, Claude |
| 2026-11-23 | Rediseño: barra lateral, tabla de 5 columnas (nombre, etapa, tipo, ramo, último contacto), filtros y búsqueda arriba, ficha en panel lateral (`/clientes?cliente=<id>`, pestañas Datos y Conversación). Fuente del sistema de Apple (SF Pro) con Inter de respaldo | Pedido del dueño: diseño limpio y profesional, guía «apple-design» de ui-skills.com | Dueño |
| 2026-11-23 | Autoguardado: texto 1 s después de la última tecla (y al salir del campo o cerrar el panel); listas, ramos y fechas al instante. Un solo aviso «Guardando… / Guardado / Reintentar» por panel | Pedido del dueño: guardar cada segundo sin botón | Dueño |
| 2026-11-23 | El bot nunca se pausa: se quitan el botón y la pausa automática al contestar el agente. La columna `contacts.bot_paused` queda sin uso | Respuesta del dueño al quitar «pausar asistente» | Dueño |
| 2026-11-25 | Vuelve la pausa por cliente, solo manual: interruptor arriba de la pestaña Conversación de la ficha (`contacts.bot_paused`). Contestar desde el portal o la app no la activa. Reemplaza «el bot nunca se pausa» del 2026-11-23 | Pedido del dueño | Dueño |
| 2026-11-25 | Un buscador para nombre, teléfono, RFC, número de serie, placas y número de póliza: columna `contacts.search_text` (minúsculas, sin acentos, placas sin guion) con índice trigram (`pg_trgm`). Lista de 50 en 50 con scroll infinito; «último contacto» en `contacts.last_contact_at`, que mantiene un trigger, en vez de una subconsulta por fila | El dueño pidió buscar por nombre, RFC y serie y que sea rápido con mucha gente; teléfono, placas y póliza los recomendó Claude y el dueño aprobó el plan | Dueño; campos extra, Claude |
| 2026-11-25 | La ficha abre en el navegador sin ir al servidor: aparece al instante con los datos de la fila y el resto llega de `GET /api/clientes/<id>`, que se pide al pasar el mouse. Las lecturas son rutas GET y no acciones de servidor porque Next ejecuta las acciones una por una. Editar ya no recarga la página | El dueño notó que la ficha tardaba | Dueño |
| 2026-12-10 | Seguimiento `Contactado` azul: `client_followups` suma `status` (`contactado` \| `atendido`, default `atendido` para preservar casos existentes), `resolved_at` y `snooze_until` nullable, con RPC `set_client_followup_status` (`service_role`, aislado por `agent_id`). El estado de la cola se eleva a `ClientsPageView` para sincronizar Por atender y la ficha (`Pólizas`, antes `Cotización`); `queryClientRecord` calcula el estado de reportes por póliza para compartir la clasificación con la tabla `Pólizas`. | Separar contacto manual de resolución por pendiente (p. ej. por recibo) sin vencimiento fijo y mantener coherencia entre ficha y cola | Dueño; diseño técnico, Antigravity |
| 2026-12-11 | Estado de autos y fusión de autos duplicados: `vehicleInsuranceStatus` deriva `Asegurado` / `No asegurado` desde pólizas vinculadas; `findDuplicateVehicleGroups` detecta duplicados por placas reales o serie similar (distancia ≤ 2); RPC `merge_vehicles` (`service_role`, aislado por `agent_id`) une dos autos en transacción, aplica overrides, reasigna `policies.vehicle_id`, audita en `field_changes` y borra el duplicado. | Evitar falsos `insured = true` en autos con pólizas canceladas y resolver autos duplicados por errores de dedo en el número de serie | Dueño; diseño técnico, Antigravity |
| 2026-12-14 | Un reporte de pendientes sin `source_report` (subido antes de etiquetar) lo reemplaza uno posterior con etiqueta de la misma aseguradora y tipo (`selectUploadScope`) | El de GNP del 8 dic nunca fue reemplazado por el del 14 dic, y un recibo ya pagado (póliza 761604727) seguía saliendo como «debe pagar» en Por atender | Claude |
| 2026-12-14 | Un recibo que salió del reporte de pendientes y no está en pagadas ni en canceladas se muestra como «Pago por confirmar» en el historial de recibos de la póliza. Sin alerta, sin cambio en Estado ni Finanzas. Detalle, riesgos y cómo deshacerlo en [`carriers/gnp.md`](carriers/gnp.md) | La ausencia no prueba el pago; GNP lista como pagado un recibo solo cuando su periodo ya empezó (comprobado con los reportes del 8 y 14 dic). Opción A elegida sobre inferir «pagado» o esperar | Dueño |
| 2026-12-15 | Causa de cancelación: `policies.cancel_cause` (`falta_pago`, `a_peticion`, `perdida_total`, `sustitucion`, `aseguradora`). César la escoge al «Marcar como cancelada»; si Quálitas trae la causa, sale primero. Finanzas resta un «Descuento» en el mes de la cancelación: 10% de la prima neta que se le regresa al cliente (80% de lo no usado si el cliente cancela, 100% si cancela la aseguradora). Las demás causas no descuentan. Sin fecha guardada, usa la fecha que reportó la aseguradora | GNP descuenta comisión del siguiente pago semanal al cancelar (lo confirmó un agente). Porcentajes de las condiciones generales GNP Auto Más; el 10% lo decidió el dueño. GNP no trae la causa en su reporte de canceladas | Dueño |
| 2026-12-19 | Lo que se puede asumir de una persona se calcula en la base, no en cada pantalla: `contacts_full_name` separa el nombre con `split_contact_name` (prefiere dos apellidos, desempata con la tabla `given_names` de CDMX, devuelve null si es suposición) y `contacts_identity` llena campos vacíos desde un CURP válido, un RFC válido que coincide con el nombre (nombre fiscal, nacimiento, tipo) y el género desde el nombre. Nunca sobrescribe. `name-split.ts` es la copia para la lectura de pólizas (`name-split-cases.json` mantiene iguales TS y SQL) e `identity-hints.ts` la copia de validación RFC (`rfc-match-cases.json` mantiene iguales `rfcMatchesName` y `public.rfc_matches_name`) | Una sola regla para Excel, pólizas, altas y bot; probado contra 461 nombres ya separados: 450 bien, 0 mal, 11 pregunta | Dueño; diseño técnico, Claude |
| 2026-12-21 | Analítica de uso con PostHog (`posthog-js` en `src/instrumentation-client.ts`, apagada sin `NEXT_PUBLIC_POSTHOG_*`). Grabaciones al 100% con todo el texto y los campos enmascarados; `?q=` se oculta antes de enviar. El agente se identifica por su id; «ver como» se identifica como el admin con `actor=admin_view_as`. Un equipo marca su navegador con `?ph_internal=1` (`internal=true`). Eventos propios: `followup_status_changed` (con segundos desde el cambio anterior) y `tab_hidden` / `tab_visible`; vistas, pestañas y ficha abierta salen de la URL en cada `$pageview` | Entender cómo usa César el portal (Por atender, lista, calendario, tiempo por persona) y separarlo del uso del equipo. Sin datos de sus clientes en PostHog | Dueño; diseño técnico, Claude |
| 2026-12-21 | PostHog pasa por nuestro dominio: `src/proxy.ts` reenvía `/r9x/*` a PostHog (US) sin las cookies de sesión, y `NEXT_PUBLIC_POSTHOG_HOST=/r9x`. El proxy administrado de PostHog no sirve: pide un dominio propio y solo tenemos `*.vercel.app` | Un bloqueador de anuncios bloqueaba la grabación y parte de los eventos al ir directo a posthog.com | Dueño; diseño técnico, Claude |
| 2026-12-21 | Cuentas reales por cartera: tabla `portfolio_members` y función `current_agent_id()` (dueño o miembro) en todas las políticas RLS; el hook de token (`engine_supabase.custom_access_token_hook`) da al miembro `tenant_id` = id del dueño, así el back ve la misma cartera. El admin (quien es `agents.id`) crea la cuenta con `auth.admin.createUser`, contraseña temporal y `must_change_password` (el proxy lleva a `/nueva-contrasena`); antes escribe una `portfolio_invites` por correo que el trigger `handle_new_user` convierte en miembro, porque `app_metadata` llega tarde al trigger. Quitar = borrar el usuario (cascada). El correo es el enlace de Supabase a `/auth/enlace` | Varias personas trabajan la misma cartera sin permisos por ahora; solo el admin agrega o quita | Dueño; diseño técnico, Claude |
