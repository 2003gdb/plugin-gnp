# Puente con Jotform

Prueba del 2026-11-20. Un agente de IA de Jotform tiene el número de WhatsApp y le pregunta al portal qué
contestar. Existe porque a cuatro personas Meta no las dejó conectar su propio número
([`connection-attempts.md`](connection-attempts.md)) y una persona del grupo de tecnología mostró un
agente de Jotform con WhatsApp funcionando. Sirve para probar el bot con clientes reales mientras se
resuelve la conexión propia. No reemplaza a Kapso.

```
cliente ─► WhatsApp ─► agente de Jotform ─► POST /api/jotform/message ─► bot del portal
cliente ◄─ WhatsApp ◄─ agente de Jotform ◄──────── { reply } ◄──────────────┘
```

El portal guarda el contacto y la conversación en el CRM, igual que con Kapso. No envía nada por su
cuenta: la respuesta la entrega Jotform.

## La llamada

`POST /api/jotform/message`, con la clave en la cabecera `X-Api-Key`. El cuerpo puede ser JSON o un
formulario.

| Campo | Qué es |
|---|---|
| `agent` | El slug del agente del portal (`/agente/<slug>`) |
| `from` | Quién escribe: el teléfono del cliente, o cualquier identificador que no cambie durante la conversación |
| `text` | El mensaje del cliente, tal cual |
| `name` | Opcional: el nombre del cliente |

Responde `{ "reply": "..." }`. `reply` va vacío si el bot está pausado o apagado para ese contacto.

## Cómo se enciende

1. Inventar una clave larga (`openssl rand -hex 32`) y ponerla en `JOTFORM_API_KEY`, en Vercel. Sin
   ella la dirección responde 404.
2. En el agente de Jotform, Train → Tools → **Send API Request**:
   - Método `POST`, dirección `https://<portal>/api/jotform/message`.
   - Cabecera `X-Api-Key` con la clave.
   - Valor fijo `agent` con el slug.
   - Valores que llena la IA: `text` (el último mensaje del cliente, palabra por palabra), `from` (su
     número de WhatsApp) y `name`.
   - En «API Execution Message», insertar el campo `reply` y nada más.
   - En «Agent Prompt», pedirle que use la herramienta en cada mensaje y conteste solo con ese mensaje.

## Probado el 2026-11-20

- La dirección responde con la clave correcta, en JSON y como formulario, y la conversación continúa
  entre un mensaje y el siguiente («Hola» → pide el nombre → «Ana López» → pide el auto). Se probó con
  `curl`, sin Jotform en medio.
- La clave vive en un archivo privado (`~/.jotform_key`) y de ahí se subió a Vercel. Pegarla desde el
  portapapeles falló tres veces: al copiar el comando de prueba, el portapapeles dejaba de tener la clave.

## Prueba por WhatsApp: Meta inhabilitó la cuenta (2026-11-20)

La herramienta se configuró en el agente de prueba y el botón «Test your API request» de Jotform recibió
la respuesta del bot. La prueba real no llegó a ocurrir:

| Hora (PST) | Qué pasó |
|---|---|
| 12:44 | Un «Hola» al número del agente. Entregado; contestó la IA de Jotform |
| 13:18 | Prueba desde el botón de Jotform. El portal respondió bien |
| 13:20 | Otro «Hola» por WhatsApp. Un solo check durante más de 5 minutos; no llegó a Jotform ni al portal |
| 13:26 | El Administrador de WhatsApp muestra la cuenta inhabilitada |

El texto de Meta:

> Cuenta inhabilitada. Esta cuenta se ha desactivado porque no cumple la Política de comercio de WhatsApp
> Business. Si crees que hemos cometido un error, puedes solicitar una revisión.

Y en el detalle de la cuenta (Inicio de ayuda para empresas):

> Desactivamos Erick Morales aseguradora y sus cuentas de WhatsApp Business porque una actividad no
> cumple la Condiciones del servicio de WhatsApp Business: incumplimiento de las Condiciones de uso
> aceptable.

Duración «Permanente»: no puede recibir, responder ni iniciar mensajes, ni agregar números. Meta ofrece
«Solicitar revisión».

La cuenta era de **Erick**, no de Carlos: la creó con su Facebook, en un portfolio nuevo llamado «Erick
Morales aseguradora», con su página del portal como sitio web. Es el número que se creía que había
funcionado en Jotform. Funcionó unas horas y envió 2 mensajes.

Es un motivo distinto y más grave que «verifica tu negocio»: Meta desactivó el negocio entero. No dice
qué actividad incumple. Era el tercer portfolio que Erick creaba en cuatro días, después de dos
restringidos; que eso lo haya disparado es una hipótesis. Jotform seguía mostrando el número como
«Successfully Connected».

## Por qué Jotform y no solo Kapso
## Por qué Jotform y no solo Kapso

Jotform también conecta el número con la ventana de Meta (Embedded Signup). Erick conectó así el número
del agente de prueba y funcionó al principio, cuando con Kapso su cuenta había quedado restringida al
momento (intentos 2 y 5 de [`connection-attempts.md`](connection-attempts.md)). Por eso se construyó el
puente.

No duró: Meta desactivó esa cuenta el mismo día (sección anterior). Con Jotform la cuenta de Erick
tardó más en caer que con Kapso, y cayó con una sanción más fuerte. No hay todavía ninguna cuenta de
alguien que no sea Carlos que siga funcionando, con ningún proveedor.

## Sin comprobar

- Que Jotform llame una vez por mensaje. En su foro hay un caso de llamadas repetidas; el portal no
  las descarta, y cada llamada avanza al bot un paso.
- Que la IA de Jotform pase `text` y `reply` sin cambiarlos.
- Que Jotform conozca el número del cliente para `from`.
- Cómo conectó su número quien mostró el agente: comprado en Jotform o con su propia cuenta de Meta.
