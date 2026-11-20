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

## Por qué Jotform y no solo Kapso

Dicho por el dueño el 2026-11-20, sin que lo viéramos en pantalla: Jotform también conecta el número
con la ventana de Meta (Embedded Signup). Carlos conectó así el número del agente de prueba. **Erick
conectó en Jotform y funcionó; con Kapso su cuenta había quedado restringida** (intentos 2 y 5 de
[`connection-attempts.md`](connection-attempts.md)).

Si se confirma, la misma persona pasa con un proveedor y no con el otro. No se sabe por qué. Falta
anotar con qué portfolio y qué número conectó Erick en Jotform, y si su bot pudo responder.

## Sin comprobar

- Que Jotform llame una vez por mensaje. En su foro hay un caso de llamadas repetidas; el portal no
  las descarta, y cada llamada avanza al bot un paso.
- Que la IA de Jotform pase `text` y `reply` sin cambiarlos.
- Que Jotform conozca el número del cliente para `from`.
- Cómo conectó su número quien mostró el agente: comprado en Jotform o con su propia cuenta de Meta.
