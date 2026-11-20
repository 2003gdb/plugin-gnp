# Kapso

Cómo conecta el portal el WhatsApp de cada agente con Kapso. Los datos salen de docs.kapso.ai, leído el
2026-11-09 y otra vez el 2026-11-17. Proyecto de Kapso: «Insurance Agents», plan Free, que permite pagar con créditos de Kapso y
la coexistencia (visto en el panel).

Desde el 2026-11-18 el portal en producción usa otra cuenta de Kapso, también en plan Free, con el
proyecto «Default project»; el 2026-11-19 pasó a una tercera, para la prueba de Erick. Se cambió para probar una conexión con portfolio nuevo; el porqué y los
pasos están en [Cambiar el portal de cuenta de Kapso](#cambiar-el-portal-de-cuenta-de-kapso).

Soporte de Kapso: por WhatsApp, en el enlace «Support» de docs.kapso.ai. Ventas: «Talk to sales» en
kapso.com/pricing.

Kapso es el proveedor de WhatsApp: el ADR 0009 del repositorio de Erick (`insurance-agent-platform`) está
aceptado, con sus condiciones antes del piloto y la Cloud API de Meta como salida. Este documento
describe cómo lo usa el portal hoy, mientras su pipeline recibe el webhook.

## Opciones de número

- **Número dedicado (lo que usa el portal desde el 2026-11-17).** Un número que no tiene WhatsApp, solo
  para el asistente. Meta lo verifica con un código por SMS o llamada. El agente contesta desde el portal.
- **Coexistencia (ya no se usa).** El número propio del agente, ya activo en la app WhatsApp Business.
  El bot y la app lo comparten. Kapso la describe como menos estable que el número dedicado, y Meta
  puede pedir «más actividad» en la app sin decir cuánta.
- **Número de EE. UU. de Kapso (Instant setup).** Digital, sin SIM, así que nunca admite coexistencia
  (soporte de Kapso: «Instant Setup numbers also cannot switch to coexistence»). El agente contestaría
  desde la bandeja de Kapso o desde el portal. Plan Free: un número gratis por usuario, que se libera
  tras 30 días sin mensajes de producción. De pago: Pro a 25 USD al mes con 3 números, y 10 USD cada uno
  más (kapso.com/pricing, 2026-11-09). Que Kapso compre números de otro país, México incluido, exige el
  complemento «Custom telephony», de 400 USD al mes, y una cuenta propia de Twilio o Telnyx.
  **Es la única opción que ha conectado**: llega ya verificado, sin SMS. Funcionó dos veces para Carlos
  (2026-11-18); a Erick, Meta le restringió la cuenta igual (2026-11-19). El número gratis se da una sola vez por usuario; si se borra, no vuelve, y el
  siguiente puede pedir depósito ([Instant setup](https://docs.kapso.ai/docs/platform/phone-numbers/instant-setup)).
  El plan Free admite un número (el panel muestra «1 / 1 phone numbers»). El portal manda
  `provision_phone_number: true` en el setup link (PR #99 del repositorio de Erick); probado el 2026-11-19, y el número gratis
  sí se dio por ese enlace.
- **Sandbox (solo pruebas).** Un número compartido de Kapso, ya en el proyecto. Se le escribe desde un
  WhatsApp personal registrado; sin plantillas; las respuestas gastan créditos de Kapso.

## Flujo

```
El agente pulsa «Conectar WhatsApp»           (src/app/actions/whatsapp.ts)
  -> startKapsoConnection                     (src/lib/whatsapp/kapso-onboarding.ts)
     crea el cliente de Kapso (una vez) y un setup link (dedicado, es, el agente paga a Meta)
  -> el agente en la página de Kapso: login de Facebook, sitio web (su página /agente/<slug>),
     número y código por SMS
  -> Kapso redirige a /whatsapp/listo?phone_number_id=...
  -> completeKapsoConnection: comprueba en la API de Kapso que el número es del cliente del agente,
     crea el webhook del número -> /api/kapso/webhook y guarda phone_number_id

El cliente escribe en WhatsApp
  -> Kapso POST /api/kapso/webhook  (X-Webhook-Signature HMAC SHA-256, X-Webhook-Event)
  -> parseKapsoDelivery -> handleInbound -> bot -> kapsoChannel.sendText (proxy de Meta)
  foto / audio / sticker -> nota para el agente, el bot no la ve. history_sync y reacciones: se ignoran
  el envío falla -> la respuesta queda como fallida (en rojo en el CRM) y el paso del bot se deshace
El agente escribe desde la app WhatsApp Business (solo con coexistencia)
  -> whatsapp.message.sent con origin business_app -> el bot se pausa para ese chat
WhatsApp no pudo entregar una respuesta
  -> whatsapp.message.failed -> el mensaje queda como fallido, con el motivo

El número se cae (bloqueo de Meta; con coexistencia, también 14 días sin abrir la app o teléfono nuevo)
  -> webhook de proyecto POST /api/kapso/project-webhook (v2) -> estado desconectado y motivo
  -> banda roja en todas las páginas; «Reconectar» usa un link de reconexión del mismo número
  Ajustes también pregunta a Kapso /health en vivo, por si se perdió un webhook
El agente terminó la página de Kapso pero no volvió
  -> Bienvenida y Ajustes buscan el número en Kapso y terminan la conexión
```

## Cómo se enciende

1. Panel de Kapso > Integrations > API keys: crear una clave de proyecto y ponerla en `KAPSO_API_KEY`
   (variables de Vercel y `web/.env.local`). Nunca en el repositorio.
2. Inventar un `KAPSO_WEBHOOK_SECRET` largo y aleatorio (por ejemplo `openssl rand -hex 32`), en los
   mismos dos sitios.
3. `APP_URL` tiene que ser la URL pública con HTTPS. Kapso redirige y manda los webhooks ahí; localhost
   no sirve.
4. El alta usa `meta_billing_mode: "customer_managed"` (ADR 0009 del repositorio de Erick (`insurance-agent-platform`)):
   cada agente registra su medio de pago en Meta durante la página de Kapso. Se fija por número y no se
   cambia después; con `partner_managed` el número quedaría atado a la línea de crédito de Kapso.
5. Desplegar. En el portal: alta, perfil, «Conectar WhatsApp» y terminar la página de Kapso con un
   número que no tenga WhatsApp.

Con `KAPSO_API_KEY` vacía el portal se queda en modo de prueba (conexión fingida y chat en el portal).

## Cambiar el portal de cuenta de Kapso

Se hizo el 2026-11-18. El portal habla con una sola cuenta de Kapso a la vez: la de `KAPSO_API_KEY`.

```
portal ──KAPSO_API_KEY──► cuenta A      los números de A responden
            cambia a
portal ──KAPSO_API_KEY──► cuenta B      los de A dejan de responder; los de B, cuando el portal los conozca
```

Pasos:

1. En Vercel, cambiar **solo** `KAPSO_API_KEY` por la clave de la cuenta nueva. `KAPSO_WEBHOOK_SECRET`
   es nuestro y no depende de la cuenta.
2. Volver a desplegar. Vercel no aplica una variable nueva hasta el siguiente despliegue.
3. En la base, los `kapso_customer_id` guardados son de la cuenta anterior y ya no sirven. Para quien no
   ha conectado: ponerlo en `null`, y el portal crea un cliente nuevo al pulsar «Conectar WhatsApp».
4. Para quien ya tiene un número en la cuenta nueva (conectado desde el panel de Kapso): poner en su
   fila de `whatsapp_connections` el id del cliente de Kapso dueño del número, `status = 'pending'`,
   `phone_number_id` y `display_phone` en `null`, y `agents.onboarding_step = 1`. Al abrir `/bienvenida`
   el portal encuentra el número, suscribe el webhook y lo guarda.

Qué se pierde: los números de la cuenta anterior siguen conectados en Meta y en Kapso, pero el portal ya
no puede contestar por ellos. Volver es poner la clave anterior y desplegar.

Lo que falló al hacerlo, para no repetirlo: la clave nueva se pegó en `KAPSO_WEBHOOK_SECRET` en vez de
`KAPSO_API_KEY`. El portal siguió con la clave vieja y no encontraba el número, sin ningún error en los
registros: Kapso devuelve una lista vacía cuando el cliente no es de esa cuenta. Se vio en Vercel, en la
columna «Updated» de cada variable. Un `KAPSO_WEBHOOK_SECRET` cambiado se arregla solo: el portal lo
vuelve a registrar en Kapso al conectar un número.

## Qué pide Meta al agente

Leído el 2026-11-17 en la documentación de Meta y de Kapso. Nada de esto lo quita Kapso: «Connecting a
number does not bypass Meta requirements».

| Necesita | De dónde sale |
|---|---|
| Una cuenta personal de Facebook | Solo el agente. Con ella entra a la ventana de Meta y crea su portfolio |
| Un número sin WhatsApp | Una SIM nueva, del agente o comprada por nosotros |
| Un sitio web del negocio | Su página `/agente/<slug>`. Si marca «mi negocio no tiene sitio web», la cuenta no puede enviar hasta verificar la empresa (Meta, «Website field optional») |
| Verificar la empresa | La documentación dice que no hace falta para empezar. Meta la exigió en los dos intentos con número propio y a Erick con número de Kapso; no la pidió en los dos de Carlos ([`connection-attempts.md`](connection-attempts.md)). Meta solo verifica empresas registradas |
| Un método de pago en Meta | Solo para escribir primero. Sin él, el panel de Meta dice «Solo tus clientes podrán iniciar conversaciones»: el cliente escribe y el bot responde (visto el 2026-11-18) |

## Llamadas a la API (`src/lib/whatsapp/kapso-api.ts`, cabecera `X-API-Key`)

- `POST /platform/v1/customers` `{ customer: { name, external_customer_id: agent.id } }`
- `POST /platform/v1/customers/{id}/setup_links` `{ setup_link: { allowed_connection_types, language, meta_billing_mode, success_redirect_url, failure_redirect_url } }` -> `data.url`
- `GET /platform/v1/whatsapp/phone_numbers?customer_id=...` -> confirma `phone_number_id`
- `GET` y luego `PATCH` o `POST /platform/v1/whatsapp/phone_numbers/{phone_number_id}/webhooks`
  `{ whatsapp_webhook: { url, secret_key, events: [received, sent, failed], active } }`. Un webhook de
  mensajes por número; se reutiliza, nunca se duplica.
- `GET` y luego `PATCH` o `POST /platform/v1/whatsapp/webhooks` (sin `phone_number_id`,
  `payload_version: "v2"`): un webhook de proyecto para `phone_number.disconnected|reconnected|offboarded|deleted`
  y `account.disabled|restricted|reinstated`. Se crea cuando un agente empieza a conectar.
- `GET /platform/v1/whatsapp/phone_numbers/{phone_number_id}/health` ->
  `checks.phone_number_connection.details.status` (CONNECTED, DISCONNECTED o UNKNOWN); Kapso lo guarda
  3 minutos.
- Setup link con `reconnect_phone_number: "+52..."` si el número se desconectó; un 422 quiere decir que
  Kapso perdió la configuración, y entonces se usa un link normal.
- `POST /meta/whatsapp/v24.0/{phone_number_id}/messages` `{ messaging_product, to, type: "text", text: { body } }`

## Falta comprobar con un número real

- Una conexión iniciada desde el portal **que pueda enviar**. La de Erick (2026-11-19) se inició en el
  portal y conectó, pero Meta restringió su cuenta y el bot no responde. Las dos que funcionan son de
  Carlos y se iniciaron en el panel de Kapso ([`connection-attempts.md`](connection-attempts.md)).
- Cuando Meta restringe la cuenta, el portal muestra el número como conectado y guarda cada respuesta
  como «No se pudo enviar», sin el motivo. Falta mostrarle al agente que su cuenta está restringida.
- Números de México: ¿`message.from` llega como `52` + 10 dígitos o `521` + 10? Si llega `521`, se
  normaliza en `parseKapsoEvent`.
- Las respuestas después de 24 horas sin mensaje del cliente fallan: hace falta una plantilla aprobada
  (`P-22`).
- El link de reconexión y los eventos del webhook de proyecto no se han probado con un número real.
- Si Kapso manda los mensajes de `history_sync` como `whatsapp.message.received` (se ignoran igual).
