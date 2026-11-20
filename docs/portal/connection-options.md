# Opciones para conectar WhatsApp

Caminos posibles para que cada agente tenga su bot, después de que los dos intentos reales terminaran en
«verifica tu empresa» ([`connection-attempts.md`](connection-attempts.md)). Junta lo que dijeron
personas de un grupo de tecnología en CDMX y lo que dice la documentación, leída el 2026-11-18.

**Ninguna opción está elegida.** Este documento solo las compara.

**Cambio del 2026-11-18, por la tarde:** la opción 1 conectó dos veces usando un número de Kapso
(intentos 3 y 4 de [`connection-attempts.md`](connection-attempts.md)), sin que Meta pidiera verificar
la empresa. Las otras opciones se escribieron antes de esas pruebas, cuando la 1 estaba bloqueada. Falta
repetir la prueba con un agente real antes de darla por buena.

**Cambio del 2026-11-19:** se repitió con Erick (intento 5) y Meta restringió su cuenta, con portfolio
nuevo y número de Kapso. La opción 1 funciona para Carlos y no para Erick; lo que cambia es la persona
que crea la cuenta de Meta. Eso vuelve a poner sobre la mesa la opción 3. El mismo día pasó lo mismo con
una tercera persona, Rodrigo (intento 6): tres personas restringidas, y solo la cuenta de Carlos pasa.
La cuenta de Facebook de Rodrigo era nueva, creada para la prueba.

```
                         ¿quién es dueño de la cuenta de Meta?
                    ┌──────────────────┴──────────────────┐
                 el agente                            nosotros
                    │                                     │
   1. Como hoy (Kapso)                     3. Números bajo nuestra empresa verificada
   2. Nosotros como Tech Provider
                    │
   4. Alianza con Meta (más adelante; se monta sobre la 2)

   5. Sin Meta: conexión no oficial (GoWA, Evolution API)
```

## Resumen

| Opción | ¿Quita el bloqueo? | Tiempo | Riesgo principal |
|---|---|---|---|
| 1. Como hoy | Con número propio, no (2 de 2 bloqueados). Con número de Kapso: sí para Carlos (2 de 2), no para Erick ni Rodrigo (2 de 2 restringidos) | Ya está hecho | No sabemos a qué agentes deja pasar Meta |
| 2. Tech Provider | No se sabe. La documentación no lo dice | «Algunas semanas» según el grupo; Meta no da plazo | Hacer el trámite y que el agente siga bloqueado |
| 3. Números bajo nuestra empresa | Sí para el agente: ya no crea cuenta de Meta | Verificar nuestra empresa, y subir el tope de números | No está comprobado que Meta lo permita; todos comparten la misma cuenta |
| 4. Alianza con Meta | No por sí sola | Largo; pide volumen que no tenemos | No aplica todavía |
| 5. No oficial | Sí: Meta no interviene | Días | Viola los términos de WhatsApp; bloqueo del número del agente |

## 1. Como hoy: el agente crea su cuenta de Meta, vía Kapso

Lo que está construido. El agente abre la ventana de Meta desde el portal, crea su cuenta de negocio y
conecta un número dedicado.

- A favor: ya funciona de nuestro lado; cada agente es dueño de su cuenta y su número.
- En contra: Meta pidió verificar la empresa en los dos intentos con número propio. Kapso dice que Meta
  solo verifica empresas registradas, y los agentes son personas sin empresa.

### Con número de Kapso (probado el 2026-11-18)

Kapso da un número de EE. UU. que llega ya verificado a la ventana de Meta: sin SIM y sin código por SMS.
Carlos conectó así dos veces, una con un portfolio que ya existía y otra con uno recién creado y la
página `/agente/<slug>` como sitio web. En las dos el bot respondió a un mensaje real.

Lo que se vio:

- Ninguno de los dos portfolios está verificado. Meta no lo pidió.
- Sin método de pago en Meta, el aviso del panel es: «Solo tus clientes podrán iniciar conversaciones».
  El cliente escribe primero y el bot responde. Alcanza para empezar.
- El límite es de 250 conversaciones iniciadas por la empresa cada 24 horas. Verificar solo lo sube.

Lo que falta:

- **Se repitió con Erick el 2026-11-19 y Meta lo restringió**: «Before you can begin messaging, you will
  need to verify your business», sin poder iniciar ni responder. Falta saber si fue por su restricción
  anterior o porque su cuenta de Facebook no tiene la historia de la de Carlos.
- Volver a mirar los dos portfolios pasados unos días, por si Meta los restringe después de revisarlos.
- El cliente ve un número de EE. UU. (+1). No se ha preguntado a ningún agente si le sirve.
- Costo: el plan Free de Kapso permite un número. Pro son 25 USD al mes con 3 números y 10 USD por cada
  uno más ([`kapso.md`](kapso.md)). Un número mexicano comprado por Kapso exige un complemento de 400 USD
  al mes.
- El portal ya pide el número a Kapso (`provision_phone_number`, PR #99 del repositorio de Erick). El número gratis del plan
  Free sí se dio por un enlace del portal.

## 2. Ser Tech Provider

Lo dijo el grupo: «toma algunas semanas, pero te desatora».

Tech Provider es una empresa con su propia app de Meta, autorizada para conectar clientes a WhatsApp.
Hoy usamos la app de Kapso; con esto usaríamos la nuestra.

Pasos, según Meta ([Become a Tech Provider][tp]):

1. Verificar **nuestra** empresa: nombre, domicilio, teléfono, correo, sitio web y, si hace falta,
   documentos.
2. Revisión de la app: icono, política de privacidad y dos videos (uno enviando un mensaje, otro creando
   una plantilla).
3. Con eso Meta da acceso avanzado a los permisos `whatsapp_business_messaging` y
   `whatsapp_business_management`.

Lo que da ([Partners][partners]): acceso a Direct Support (tickets directos con Meta) y nuestra propia
ventana de conexión. No da línea de crédito: cada cliente pone su tarjeta, salvo que nos unamos a un
Solution Partner.

Kapso ofrece eso último ([Multi-Partner Solutions][mps]): nosotros somos el Tech Provider, Kapso paga
los mensajes con su línea de crédito y nos lo descuenta de un saldo prepagado, con 5 % de comisión.
Solo en sus planes Platform o Enterprise.

**Lo que no está comprobado:** que ser Tech Provider evite que Meta pida verificar al agente. La
documentación dice lo contrario para los topes: «your clients must verify their business» para subir
límites de mensajes y de números. No dice nada sobre el bloqueo inicial que vimos. Hay que preguntarle a
quien lo recomendó qué le desatoró exactamente.

Otro tope: conectar más de 200 cuentas por semana exige ser Meta Business Partner
([Embedded Signup][es]).

## 3. Números bajo nuestra empresa verificada

Lo dijo el grupo: verificarse como empresa permite tener muchos números; ellos tienen hasta 4,000.

Aquí el agente no crea cuenta de Meta. Nosotros verificamos una sola empresa y registramos en ella un
número por agente.

Topes de números, según Meta ([Business phone numbers][numbers]):

- Cuenta nueva: 2 números.
- Sube a 20 de forma automática al verificar la empresa o al llegar al límite de 2,000 mensajes.
- Más de 20: la página de Meta no dice cómo. Vonage dice que sube solo con uso y buena calidad
  ([Vonage][vonage]); Twilio dice que se pide por ticket a Meta ([Twilio][twilio]).

Los 4,000 del grupo no están comprobados, pero encajan con que 20 no es el techo.

- A favor: el agente no pasa por Meta, así que no hay bloqueo de verificación para él. Es el único camino
  oficial que quita el paso que falló.
- En contra:
  - **No encontré una página de Meta que diga si se permite** registrar números de otras personas bajo
    nuestra cuenta. Twilio dice que quien registra WhatsApp a nombre de terceros debe ir por el programa
    de Tech Provider ([Twilio, API][twilio-api]).
  - El nombre que ven los clientes debe corresponder al negocio de la cuenta. No sé si Meta acepta el
    nombre de cada agente.
  - El límite de mensajes y la calificación de calidad son de la cuenta entera: un agente que haga spam
    afecta a todos.
  - Nosotros pagamos los mensajes y somos responsables ante Meta.
  - Contradice lo decidido el 2026-11-17 (cada agente con su propia cuenta).

### Cómo se pasa de 2 a 20 números (leído el 2026-11-20)

Meta da tres caminos; basta uno ([Scale your account][scale]):

| Camino | Qué pide | Tiempo |
|---|---|---|
| Verificación de Meta | Documentos de la empresa | 10 minutos a 14 días hábiles |
| Verificación por el partner | Un Solution Partner Select o Premier manda los documentos por nosotros. No pide sitio web en la ventana de conexión ([Partner-led][plbv]) | Minutos; hasta 24 horas |
| Mensajes de calidad | 1,000 conversaciones en 30 días seguidos. Sin documentos | 30 días |

Los documentos son los mismos en los dos primeros: acta constitutiva, registro o licencia del negocio,
constancia fiscal emitida por el gobierno o estado de cuenta bancario del negocio. No sabemos si Kapso
tiene el nivel Select o Premier.

Más de 20: sigue sin respuesta oficial. En el foro de Meta, un proveedor preguntó cómo registrar 1,000
números, uno por vendedor, en un portfolio verificado; lleva 6 meses sin respuesta ([foro][forum-1000]).
Otro hilo: a un desarrollador sin empresa le rechazaron la verificación con su estado de cuenta personal
([foro][forum-tp]).

Los 4,000 números del grupo pueden ser de dos formas, y no sabemos cuál:

```
A) un portfolio suyo ── 4,000 números           (Meta les subió el tope)
B) su app ── 4,000 portfolios de clientes ── 1 número cada uno   (Tech Provider)
```

En B cada cliente pasa por la ventana de Meta con su propia cuenta: es lo que les falló a Erick, César y
Rodrigo. Solo A nos quita ese paso.

### Decisión del 2026-11-20: el número de César en el portfolio de Carlos

Carlos: «Vamos a usar el numero de Cesar con mi portafolio». Es la versión chica de abajo. Un portfolio
sin verificar admite 2 números.

### Versión chica, sin verificar nada: Carlos crea la cuenta de cada agente

Idea del 2026-11-19, sin probar. La ventana de Meta liga el número a quien entra con su Facebook, no a
quien generó el enlace. El agente pulsa «Conectar WhatsApp» en el portal y le manda el enlace a Carlos;
Carlos lo abre con su Facebook, crea el portfolio y la cuenta de WhatsApp con el nombre del agente, y
elige el número de Kapso. El agente abre `/bienvenida` y el portal encuentra el número. No pide cambios
de código.

- A favor: los dos intentos en que Carlos creó la cuenta funcionaron, uno con portfolio nuevo.
- En contra: Carlos queda como dueño de todas las cuentas y, si Meta restringe su Facebook, se caen
  todas. No se sabe cuántos portfolios deja crear Meta por persona. Sigue sin encontrarse una página de
  Meta que diga si se permite. Dos conexiones no son una regla.

## 4. Alianza con Meta y certificaciones

Lo dijo el grupo: «están en alianza con Meta y toman certificaciones».

Hay tres niveles ([Partners][partners]):

| | Tech Provider | Tech Partner | Solution Partner |
|---|---|---|---|
| Es Meta Business Partner | No | Sí | Sí |
| Línea de crédito | No | No | Sí |
| Direct Support | Sí | Sí | Sí |
| Puede verificar al cliente en su nombre | No | No | Solo niveles Select y Premier |

Para subir de Tech Provider a Tech Partner, Meta pide ([Upgrade to a Technology Partner][upgrade]):

- 2,500 mensajes diarios en promedio, en los últimos 7 días.
- 10 cuentas activas.
- Buena calidad: 10 días o menos de baja calidad al mes.
- **Capacitación Meta Blueprint** y una autocertificación de cumplimiento. Estas son las
  «certificaciones».

Da capacitación, soporte, reportes y un programa de incentivos. Ser Solution Partner es, según Meta,
«a lengthy process».

No aplica hoy: no tenemos el volumen. Sirve saber que existe y que se monta sobre la opción 2.

## 5. Conexión no oficial: GoWA o Evolution API

El agente escanea un código QR, como en WhatsApp Web. Meta no interviene: no hay cuenta de negocio ni
verificación.

- [GoWA][gowa]: código abierto (licencia MIT), varias cuentas en un servidor, trae servidor MCP. Su
  propio README dice: «This project is unofficial and not affiliated with WhatsApp» y recomienda la
  plataforma oficial para producción.
- [Evolution API][evo]: código abierto; ofrece la vía no oficial (Baileys) y también la oficial. La
  oficial pasa por el mismo trámite de Meta.

Experiencia contada en el grupo (no comprobada por nosotros):

- De 5 números, les bloquearon 1 en lo que va del año. Lo atribuyen a no «calentar» el número.
- Algunas actualizaciones desconectaron los bots. Se arregla volviendo a enlazar el número, en menos de
  5 minutos, pero a veces se enteran cuando el cliente llama porque el bot no responde.
- Otra persona usa WhatsApp Web para evitar la API y cree que pronto tendrá que cambiarse.

- A favor: rápido, sin costo de Meta por mensaje, el agente usa su número actual.
- En contra:
  - Viola los términos de WhatsApp. El número bloqueado sería el del agente.
  - 1 de 5 es su muestra, no una tasa. A 1,000 agentes no sabemos cuántos bloqueos serían.
  - Hay que vigilar las desconexiones nosotros.
  - El producto maneja datos de clientes de seguros sobre una conexión no autorizada.

## Verificar nuestra empresa: qué pide Meta

Hace falta para las opciones 2 y 3. No hace falta para la 1.

Meta verifica negocios registrados ante las autoridades de su país. Documentos que acepta
([Meta, documentos oficiales][verify-docs]):

| Para comprobar | Documentos |
|---|---|
| Nombre legal | Acta o certificado de constitución; registro o licencia del negocio; documento fiscal emitido por el gobierno (no vale uno presentado por uno mismo); estado de cuenta bancario del negocio |
| Domicilio y teléfono | Los anteriores, o un recibo de servicios que muestre el nombre legal |

Además Meta confirma el contacto con un código al teléfono o correo del negocio, o verificando el dominio.

Lo que no viene de Meta:

- 360dialog recomienda un sitio web con SSL que muestre el mismo nombre, domicilio y teléfono, y un
  correo del mismo dominio.
- Leído en terceros y sin comprobar: que la constancia de situación fiscal descargada del SAT puede
  contar como presentada por uno mismo, que un dominio con menos de 7 días se rechaza y que la revisión
  tarda hasta 14 días hábiles.

Un dato propio: el portfolio «Mindle», a nombre de Carlos como persona, pidió la verificación y Meta la
rechazó («Se rechazó tu solicitud […] No se pudo verificar»). No se vio el motivo ni qué documentos se
enviaron. Hoy no tenemos empresa constituida ni nombre.

## Otras piezas evaluadas el 2026-11-18

### Números 555 de Meta

Meta ofrece números gratis dentro de la misma ventana de conexión ([Embedded Signup][es]):

- Hasta dos por negocio, de EE. UU. (+1) con clave 555, verificados de forma automática.
- Hasta que Meta apruebe el nombre visible, solo pueden enviar 5 mensajes cada 24 horas.
- No se pueden mover a otra cuenta de WhatsApp ni usar fuera de la plataforma.
- Aparecen solos «if your business customers are eligible». Meta no dice ahí quién lo es.

A Carlos no le apareció la opción en ninguno de sus dos intentos, los dos por *instant setup* de Kapso.
No se sabe si fue por la ruta, por el portfolio o porque Kapso no la muestra. Wati los describe como
números «primarily meant for testing» ([Wati][wati-555]).

### Zernio

Otro proveedor, recomendado como alternativa a Kapso ([Zernio][zernio]). Se presenta como Tech Provider
de Meta. Su página promete «No Meta Business verification process», pero su documentación dice que la
conexión pasa por la misma ventana: «Embedded Signup is the only browser route onto Meta's Cloud API»
([Zernio, docs][zernio-docs]). La documentación de conexión no menciona la verificación del negocio.

- Distinto a Kapso: vende números mexicanos (8 a 9 USD al mes) que llegan ya verificados; 2 cuentas y
  10,000 mensajes gratis al mes. No tiene número gratis: el más barato cuesta 3 USD al mes.
- No se probó. El portal está hecho sobre Kapso; cambiar de proveedor es otro trabajo.

## Contexto: hacia dónde va Meta

Opiniones del grupo: Meta va a forzar cada vez más el uso de su API o de sus propios agentes.

Lo que encontré:

- **Muse** es el agente personal de Meta para consumidores, anunciado en septiembre de 2026; se usa
  desde su app o desde WhatsApp ([Meta][muse]). Para negocios existe **Meta Business Agent**.
- Los términos de WhatsApp Business prohíben a proveedores de IA usar la plataforma cuando un asistente
  de uso general es el producto principal. Un bot propio de un negocio queda permitido. Esto lo leí en un
  resumen de terceros ([Omago][omago]), no en los términos originales.

## Qué falta averiguar

Primero, lo que decide si la opción 1 basta:

- ¿Funciona que Carlos cree la cuenta de Meta de un agente? Es la versión chica de la opción 3 y no se
  ha probado para un tercero. Rodrigo, una tercera persona, quedó restringido igual que Erick (intento 6).
- ¿Siguen sin restricción los dos portfolios de Carlos pasados unos días?

Si la respuesta es sí, las preguntas de abajo dejan de ser urgentes.

1. A quien recomendó ser Tech Provider: ¿qué bloqueo tenía y qué cambió después? ¿Sus clientes son
   empresas o personas?
2. A quien tiene 4,000 números: ¿están bajo su empresa o bajo la de cada cliente? ¿Qué nombre ve el
   cliente final? ¿Cómo subieron de 20?
3. A Kapso: ¿qué dispara «verify your business» en cuentas nuevas? ¿Su plan Platform con MPS cambia
   algo para personas sin empresa?
4. A Meta (ticket de desarrollador): ¿se puede registrar bajo una empresa verificada el número de cada
   agente independiente?
5. ¿Qué documentos acepta Meta de una persona física en México?

## Fuentes

Leídas el 2026-11-18.

[tp]: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers
[partners]: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview
[upgrade]: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/upgrade-to-tech-partner
[es]: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview
[numbers]: https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers
[mps]: https://kapso.com/whatsapp-multi-partner-solutions
[vonage]: https://api.support.vonage.com/hc/en-us/articles/13159743458460-WhatsApp-Platform-Phone-Number-Limits
[twilio]: https://www.twilio.com/docs/api/errors/63104
[twilio-api]: https://www.twilio.com/docs/whatsapp/api
[gowa]: https://github.com/aldinokemal/go-whatsapp-web-multidevice
[evo]: https://docs.evolutionfoundation.com.br/es/evolution-api
[muse]: https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/
[omago]: https://www.omago.ai/blog/meta-whatsapp-ai-chatbot-policy-2026-what-changed
[scale]: https://www.facebook.com/business/help/595597942906808
[plbv]: https://www.facebook.com/business/help/995114135706133
[forum-1000]: https://developers.facebook.com/community/threads/1420153059835641/
[forum-tp]: https://developers.facebook.com/community/threads/2179585512974874/
[verify-docs]: https://www.facebook.com/business/help/159334372093366
[wati-555]: https://support.wati.io/en/articles/11463159-getting-a-free-whatsapp-business-phone-number-from-meta
[zernio]: https://zernio.com/whatsapp
[zernio-docs]: https://docs.zernio.com/platforms/whatsapp
