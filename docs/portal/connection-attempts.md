# Intentos reales de conexión

Qué pasó cada vez que una persona real intentó conectar un número de WhatsApp desde el portal. Existe
porque la documentación de Meta y de Kapso dice que se puede conectar sin verificar la empresa, y los
dos primeros intentos reales terminaron en «verifica tu empresa». Se pidió el 2026-11-18, tras el
segundo. El tercero y el cuarto, ese mismo día, sí conectaron. El quinto y el sexto, el 2026-11-19, conectaron y
quedaron restringidos.

**Resultado hasta hoy: 7 intentos, 2 conexiones que funcionan. Las dos son de Carlos. Otras tres
personas quedaron restringidas y a una cuarta Meta no le dejó crear el portfolio.**

```
portal ──► Kapso (setup link) ──► ventana de Meta ──► negocio ──► sitio web ──► número ──► ¿puede enviar?
César   ✅        ✅                    ✅              ✅        (sin sitio)     ✅ SMS        ❌ verifica tu empresa
Erick   ✅        ✅                    ✅              ✅            ✅          ✅ tras 1 error  ❌ verifica tu empresa
Carlos  (panel de Kapso)                ✅          ya existía    el del negocio  ✅ de Kapso    ✅ el bot respondió
Carlos  (panel de Kapso)                ✅            nuevo           ✅          ✅ de Kapso    ✅ el bot respondió
Erick   ✅        ✅                    ✅            nuevo           ✅          ✅ de Kapso    ❌ verifica tu empresa
Rodrigo ✅        ✅                    ✅            nuevo           ✅          ✅ de Kapso    ❌ verifica tu empresa
```

En los dos primeros el portal y Kapso respondieron bien. Lo que falló pasó dentro de la ventana de Meta,
donde ni el portal ni Kapso ven nada.

## Intento 1: César, 2026-11-12

| | |
|---|---|
| Método | Coexistencia, `customer_managed` |
| Cuenta de Meta | Portfolio nuevo, creado dentro de la ventana. Sin sitio web ni domicilio |
| Número | SIM nueva, sin WhatsApp. Meta la llevó por la ruta de SMS |
| Resultado | La cuenta de WhatsApp quedó restringida desde el primer intento: «Antes de poder empezar a enviar mensajes, tendrás que verificar tu empresa» |
| Errores al reintentar | `2655121` (restringida), `2655122` (número ya registrado), `2388386` (no puede agregar números) |

No se sabe si marcó «mi negocio no tiene sitio web».

## Intento 2: Erick, 2026-11-17

| | |
|---|---|
| Método | Número dedicado, `customer_managed`, con su página `/agente/<slug>` como sitio web |
| Cuenta de Meta | Portfolio nuevo, creado dentro de la ventana: nombre, correo, categoría, sitio web y zona horaria |
| Número | Línea nueva de EE. UU. (eSIM de Tello) |
| Resultado | Meta pidió verificar la empresa, igual que con César. No se guardó el texto exacto ni el código |

Lo que pasó, en orden:

1. **Sitio web.** Meta respondió «No hemos podido abrir este sitio web. Comprueba el enlace y vuelve a
   intentarlo». En los registros de Vercel, el robot de Meta (`facebookexternalhit`) pidió
   `/robots.txt` y recibió una redirección a la pantalla de entrada; 28 segundos después abrió la página
   con un 200. Se corrigió `robots.txt` (#97) y, al reintentar, Meta aceptó el enlace. No está
   comprobado que `robots.txt` fuera la causa.
2. **Número.** Meta respondió con el código `3441072`: «This number is on the WhatsApp Business app, and
   this partner can't connect Business app numbers yet». Erick nunca abrió la app con ese número. La
   explicación probable es que el operador le dio un número que tuvo otro dueño; no está comprobada.
   Registró el número en WhatsApp Business, borró la cuenta y reintentó.
3. **Verificación.** Tras pasar el número, Meta pidió verificar la empresa.

## Intento 3: Carlos, 2026-11-18

Prueba hecha a propósito para ver si un portfolio que ya existe pasa por la ventana.

| | |
|---|---|
| Método | Número dedicado, desde el panel de Kapso (Phone numbers → Set up number), no desde el portal |
| Cuenta de Meta | Portfolio «Mindle», de otro proyecto de Carlos. Ya existía en agosto de 2026 y tiene un número mexicano conectado, con calidad alta |
| Verificación del portfolio | **No está verificado.** Su Centro de seguridad dice: «Se rechazó tu solicitud […] No se pudo verificar» |
| Sitio web | `mindle.mx`. Meta lo tomó del portfolio y no dejó cambiarlo, igual que el país |
| Cuenta de WhatsApp | Nueva, creada en la ventana: «Carlos Galvez Seguros», categoría Servicios profesionales |
| Número | De EE. UU., el gratis de Kapso (*instant setup*). Llegó ya verificado: sin SMS ni llamada |
| Resultado | Conectado en Kapso y en Meta. Meta no pidió verificar la empresa en ningún paso |

Comprobado después de conectar:

- Un «Hola» desde un WhatsApp personal recibió la respuesta del bot en el mismo minuto.
- El panel de Meta avisa: «Falta un método de pago válido. Solo tus clientes podrán iniciar
  conversaciones […] No podrás enviar mensajes a los clientes hasta que agregues un método de pago».
  Sin tarjeta, el cliente escribe primero y el bot responde.
- El límite del portfolio es de 250 conversaciones iniciadas por la empresa cada 24 horas.

No se probó desde el portal: el enlace lo generó el panel de Kapso. El portal sí recibió el mensaje y
respondió.

## Intento 4: Carlos, portfolio nuevo, 2026-11-18

Prueba hecha para separar las dos cosas que cambiaron en el intento 3: esta vez el portfolio es nuevo
y solo se repite el número de Kapso.

| | |
|---|---|
| Método | Número dedicado, desde el panel de una segunda cuenta de Kapso (plan Free, *instant setup*) |
| Cuenta de Meta | Portfolio nuevo, creado dentro de la ventana: nombre, correo, categoría, país México y sitio web |
| Sitio web | La página `/agente/carlos` del portal. Meta la aceptó |
| Número | De EE. UU., el gratis de esa cuenta de Kapso. Llegó ya verificado |
| Resultado | Conectado en Kapso y en Meta. Meta no pidió verificar la empresa |

Comprobado después de conectar:

- El panel de Meta del portfolio nuevo no muestra ninguna restricción: 0 de 250 conversaciones y 1 de 2
  números. «Verifica tu empresa» aparece solo como forma de subir el límite. El aviso de método de pago
  es el mismo del intento 3.
- El portal se cambió a esa cuenta de Kapso (`KAPSO_API_KEY`) y encontró el número solo al abrir
  `/bienvenida`. Un «Hola» desde un WhatsApp personal recibió la respuesta del bot un minuto después.
- La pantalla del número no ofreció un número 555 de Meta en ninguno de los dos intentos de Carlos.

Es una foto del mismo día: Meta puede restringir una cuenta después de revisarla.

Al cambiar el portal de cuenta, el número del intento 3 dejó de responder: sigue conectado en Meta y
en la primera cuenta de Kapso, pero el portal ya no tiene su clave.

## Intento 5: Erick, número de Kapso, 2026-11-19

Prueba hecha para separar lo que quedaba: mismo camino que el intento 4, con otra persona.

| | |
|---|---|
| Método | Número dedicado, **desde el portal**. El enlace ya pide a Kapso un número (`provision_phone_number`, PR #99 del repositorio de Erick) |
| Cuenta de Kapso | Una tercera, en plan Free. El número gratis sí se dio por un enlace del portal |
| Cuenta de Meta | Portfolio nuevo, «Erick Morales Seguros1», creado dentro de la ventana |
| Número | De EE. UU., de Kapso, ya verificado |
| Resultado | Conectado en el portal. Meta restringió la cuenta: el bot recibe y no puede responder |

Lo que pasó, en orden:

1. El portal guardó el número como conectado cuando Erick volvió a `/bienvenida`. Es la primera conexión
   iniciada desde el portal.
2. Un «Hola» desde un WhatsApp personal llegó al portal. La respuesta del bot quedó como fallida, igual
   que otra respuesta 30 segundos antes. El portal solo guarda «No se pudo enviar»; los registros de
   Vercel no traen el motivo.
3. En Meta, «Estado de la cuenta: Restringida. Tu cuenta se ha restringido».

El texto exacto, en el detalle de la cuenta (Inicio de ayuda para empresas):

> Before you can begin messaging, you will need to verify your business.
>
> Restrictions. Duración: Permanente
> - You can't start conversations with customers
> - You can't respond to messages from customers
> - You can't have phone numbers added to it

Y a la derecha: «Antes de poder empezar a enviar mensajes, tendrás que verificar tu negocio», con el
botón «Iniciar verificación». La restricción está sobre la cuenta de mensajes «Default project - Kapso».

Es la primera vez que se guarda el texto. Coincide con los errores del intento 1 (`2655121`, restringida;
`2388386`, no puede agregar números).

Las recomendaciones de seguridad que muestra el portfolio (dominios de confianza, passkeys) no son la
restricción.

## Intento 6: Rodrigo, 2026-11-19

Prueba hecha para separar lo que dejó abierto el intento 5: otra persona, que no es Erick ni César.

| | |
|---|---|
| Método | Número dedicado de Kapso. Rodrigo creó su página en el portal (`/agente/rodrigo-zepeda`) y pulsó «Conectar WhatsApp» |
| Cuenta de Meta | La de Rodrigo. **Su cuenta de Facebook era nueva: la creó para esta prueba** |
| Número | De EE. UU., de Kapso |
| Resultado | Meta desactivó la cuenta y pide verificar el negocio |

El texto, en «Primeros pasos con WhatsApp Business» del Administrador de WhatsApp:

> Desactivamos tu cuenta Rodrigo Zepeda, por lo que algunas funciones de mensajes no están disponibles.
> Verifica tu negocio para resolver problemas con la cuenta.

con el botón «Ir a la tarea de verificación del negocio». La misma pantalla dice, sobre el número:
«Ponte en contacto con Kapso para resolver el problema de conexión del número de teléfono».

Como su Facebook era nuevo, no había intentado antes conectar WhatsApp Business. Eso descarta una
restricción anterior, pero deja otra explicación: una cuenta de Facebook recién creada no tiene
ninguna historia, y no representa a un agente con una cuenta personal de años.

No se anotó: en qué cuenta de Kapso quedó el número, ni si se probó enviar un mensaje. Cuando se miró, el portal
todavía lo tenía como pendiente.

## Intento 7: Javier, 2026-11-20

Otra persona, esta vez con una cuenta de Facebook que sí usa. No llegó a conectar, por un motivo
distinto a los anteriores.

| | |
|---|---|
| Método | Número dedicado de Kapso |
| Cuenta de Meta | La de Javier, con uso previo |
| Dónde se detuvo | En la pantalla de datos del negocio, al crear el portfolio |
| Resultado | Meta no le deja crear portfolios |

El texto:

> You're no longer allowed to use Meta technologies to advertise. You can't run ads, manage advertising
> assets, or create new ad accounts or business portfolios. (#1404163)

Es una restricción de publicidad sobre su cuenta personal de Facebook, anterior a esta prueba. No es
el «verifica tu negocio» de los otros intentos: ni siquiera llegó al número. No se sabe por qué la
tiene.

Se intentó ver el motivo y no se pudo: `facebook.com/accountquality` no le cargó, aunque el resto de
Facebook sí, y tampoco se encontró por los menús de ayuda. El motivo quedó sin saberse.

Para la pregunta que se quería responder (¿pasa una persona con Facebook de uso normal?), este intento
no cuenta. Sí muestra otro freno posible para un agente: una cuenta de Facebook con restricción de
anuncios no puede crear el portfolio.

## Fuera de Kapso: Jotform, 2026-11-20

No es un intento desde el portal. Erick conectó un número en Jotform, que también usa la ventana de
Meta, con un tercer portfolio nuevo («Erick Morales aseguradora»). Funcionó unas horas y envió 2
mensajes. El mismo día Meta desactivó el negocio entero por «incumplimiento de las Condiciones de uso
aceptable», con duración permanente. Texto completo en [`jotform.md`](jotform.md).

Con esto, las tres cuentas de Meta que creó Erick están frenadas: dos restringidas (Kapso) y una
desactivada (Jotform).

## Qué cambió entre los intentos y qué no

| | César | Erick, intento 2 | Carlos, intento 3 | Carlos, intento 4 | Erick, intento 5 |
|---|---|---|---|---|---|
| Resultado | Bloqueado | Bloqueado | Conectado | Conectado | Conecta, restringido |
| Portfolio de Meta | Nuevo | Nuevo | Ya existía, con un número en uso | Nuevo | Nuevo |
| Portfolio verificado | No | No | No (rechazado) | No | No |
| Sitio web | Ninguno | Página `/agente/<slug>` | Dominio propio del portfolio | Página `/agente/<slug>` | Página `/agente/<slug>` |
| Número | SIM propia | EE. UU., eSIM de Tello | EE. UU., de Kapso, ya verificado | EE. UU., de Kapso, ya verificado | EE. UU., de Kapso, ya verificado |
| Coexistencia | Sí | No (dedicado) | No (dedicado) | No (dedicado) | No (dedicado) |
| Persona sin empresa registrada | Sí | Sí | Sí | Sí | Sí |
| Cuenta de Facebook de quien conecta | No se sabe | No se sabe | Administra tres portfolios y una app publicada | La misma | La de Erick, que ya tenía un portfolio restringido (intento 2) |

Lo que descartan los cinco juntos:

- La verificación no es requisito para todos: los dos portfolios de Carlos funcionan sin ella.
- Un portfolio con historia no es requisito: el intento 4 conectó con uno recién creado.
- Un dominio propio no es requisito: el intento 4 usó la página del agente.
- **El número de Kapso no basta:** el intento 5 lo usó y Meta restringió la cuenta.

Entre el intento 4 y el 5 cambia una sola cosa: la persona que entra a la ventana de Meta. Mismo camino,
mismo tipo de portfolio, de número y de sitio web. El intento 6 (no está en la tabla) dio lo mismo con
una tercera persona.

Con seis intentos: a César, Erick y Rodrigo Meta les pide verificar; a Carlos no. La restricción
anterior de Erick ya no alcanza como explicación: Rodrigo nunca lo había intentado y le pasó lo mismo.
Pero su Facebook era de ese mismo día, así que su caso tampoco dice qué pasa con una cuenta personal
normal. Lo que queda es que la cuenta de Carlos es la excepción: administra tres portfolios y una app
publicada. Qué parte de esa historia cuenta no se sabe. Meta no publica cuándo exige la verificación.

No está anotado de cuándo son las cuentas de Facebook de César y de Erick ni cuánto las usan.

## Qué dice la documentación, leída el 2026-11-18

Dice que verificar no es obligatorio:

- Kapso, [Business verification](https://docs.kapso.ai/docs/whatsapp/business-verification): «You can
  keep messaging without verification» y «Meta only verifies registered businesses. If you don't have
  one, you can still message without verification».
- Meta, [Messaging limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits):
  «Newly created business portfolios have a messaging limit of 250», y verificar aparece como forma de
  subirlo.
- Meta, [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview):
  con un Solution Partner, «the customer can begin using your or your partner's app for messaging
  immediately».

Y avisa de que Meta puede exigirlo igual:

- Kapso, [Connect WhatsApp](https://docs.kapso.ai/docs/how-to/whatsapp/connect-whatsapp): «Connecting a
  number does not bypass Meta requirements. Display-name review, business verification, WABA review […]
  can still block production sending after the number is connected».
- Kapso, [Account restrictions](https://docs.kapso.ai/docs/how-to/whatsapp/account-restrictions): la
  restricción «Verify your business» se resuelve en Security Center, y cambiar a número dedicado, a un
  número nuevo o a uno de Kapso «doesn't avoid a restriction on the same business».
- Meta, [Website field optional](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/website-optional):
  sin sitio web, «The customer will not be able to send messages until their business is verified».

La documentación dice «se puede», no «siempre se puede». La regla de cuándo Meta lo exige no está en
ninguna de estas páginas.

## Qué no sabemos

- Qué dispara el bloqueo en una cuenta nueva.
- Si una persona sin empresa registrada puede pasarlo: Kapso dice que Meta solo verifica empresas
  registradas.
- Qué tiene la cuenta de Facebook de Carlos que Meta deja pasar, y si otra cuenta con historia parecida
  también pasaría.
- Si pasa una persona con una cuenta de Facebook personal de años y uso normal, sin portfolios ni
  anuncios, que nunca lo haya intentado. Rodrigo no sirve para saberlo: su cuenta era nueva.
- De cuándo son las cuentas de Facebook de César y de Erick.
- Si los portfolios de los intentos 3 y 4 siguen sin restricción pasados unos días. El número del
  intento 4 apareció en Kapso como «Payment issue» al día siguiente; no se ha vuelto a probar si envía.
- Qué pide «Iniciar verificación» a una persona sin empresa.
- Quién puede pedir un número 555 de Meta y si la ventana de Kapso lo ofrece.
- El texto y el código exactos del bloqueo de Erick, y en qué pantalla salió.

## Para el próximo intento

- Que Carlos termine la ventana de Meta por un agente: el agente genera el enlace en el portal y Carlos
  lo abre con su Facebook. Prueba si basta con que la cuenta la cree alguien a quien Meta deja pasar
  ([`connection-options.md`](connection-options.md), opción 3).
- Las tres cuentas Free de Kapso ya usaron su número: hace falta plan de pago o borrar un número.
- Guardar captura de cada pantalla y de cada error, con su código.
- Comprobar antes que el número no tiene cuenta de WhatsApp, aunque la línea sea nueva: buscarlo desde
  otro celular.
- Preguntar a soporte de Kapso qué dispara «verify your business» en cuentas nuevas y si su verificación
  asistida sirve para personas sin empresa.
