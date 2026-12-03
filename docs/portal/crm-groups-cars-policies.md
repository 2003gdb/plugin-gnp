# CRM: grupos, carros y pólizas

Plan para que el portal guarde lo que hace falta para hacer una póliza en GNP.
Las decisiones de producto viven en el objetivo del producto (`.claude/skills/product-goal`, 2026-12-01).
Los campos de GNP están en [gnp-policy-fields.md](gnp-policy-fields.md).

## Modelo

```
Grupo (persona principal + integrantes)
 │
 ├─ Persona = una fila de contacts (todas salen en la tabla)
 │    nombre, apellidos, RFC, tipo de persona, nacimiento, género, nacionalidad,
 │    correo, teléfono, domicilio, datos fiscales, PEP, "Más datos"
 │
 ├─ Carro (se guarda una vez)
 │    serie, placas, motor, marca, submarca, descripción, año, tipo,
 │    procedencia (default residentes), uso, estado donde circula, clave GNP
 │
 └─ Póliza (una por carro y vigencia; un carro tiene varias en el tiempo)
      aseguradora, número, póliza anterior, emisión, inicio, fin, paquete, coberturas,
      forma de indemnización, periodicidad, pagos, primas, comisión, recibos,
      negocio, vía de pago, descuentos, autorización especial, agente, "fila original"
      └─ personas con rol: contratante, conductor, asegurado, beneficiario
```

- **Tablas nuevas en `public`:**
  - `vehicles`, `policies` y `policy_people` (persona + rol);
  - `field_changes` (historial: quién, cuándo, valor anterior);
  - `agent_gnp_settings`: lo que César decide en GNP, como valores por defecto que se cambian en cada póliza.
- **`contacts`:**
  - gana las columnas de persona y `group_main_id`, que apunta a la persona principal;
  - sus columnas viejas de póliza (`policy_number`, `vin`, `plates`, …) se quedan, pero el portal deja de usarlas.
- **Estado de la póliza:** vigente o vencida según las fechas. "Posible cancelación" si el Excel trae O.T. o fecha de cancelación. "Cancelada" solo si César la marca.
- **Nada se borra:** una póliza se marca cancelada y un carro "ya no asegurado".
- **Cada cambio:** se hace con ventana + confirmar y queda en `field_changes`.

## Ficha del cliente

| Pestaña | Contenido |
|---|---|
| Perfil (abre primero) | Relación comercial; notas (un texto libre); negocio y trabajo (con autocompletar); Familia |
| Cotización | Persona, domicilio, grupo, carros y pólizas; solo las columnas del Excel de César, el resto tras ⋯ |
| WhatsApp | La conversación actual del bot; ahí contesta César |

```
Perfil ──────────────┐     Cotización ─────────────────────────────┐
 negocio, trabajo,   │      👤 Persona  🏠 Domicilio  👥 Grupo      │
 esposa(o), hijos    │      🚗 cada carro                           │
 relación comercial  │      📄 cada póliza: aseguradora, carro,     │
 notas               │         vence, estado (abre: sus campos)    │
─────────────────────┘      ⋯ = campos de GNP que el Excel no tiene ┘
```

- **Editar:** clic en el dato; se guarda solo (también RFC, serie y placas). Cada cambio queda en
  `field_changes`, menos las notas.
- **Sin avisos** de "para cotizar falta".
- **Familia** (Perfil): las personas del grupo con parentesco (`relationship`), edad, teléfono, género,
  ¿maneja?, ¿seguro con otra? y si tienen póliza vigente con César. Un familiar con
  `direct_contact = false` vive solo en la ficha (no sale en la tabla); "César la contacta" lo vuelve
  principal. Sugerencias: clientes con mismo teléfono, domicilio o apellido (+ C.P.); un "No" queda en
  `not_family` y no vuelve a salir. Migración `20261203034954_client_family.sql`.
- **Migración `20261203025423_client_profile.sql`:** `contacts` gana `business`, `occupation`,
  `spouse_name`, `children_count` y `notes`; se editan con `edit_portfolio_field`.
- **Datos muertos fuera (2026-12-02):** sin "Conversación anterior", "Portal anterior", "Probar
  asistente" ni el paso 4 del alta (el alta termina al conectar WhatsApp). La tabla de clientes pierde
  "Etapa anterior" y "Contacto anterior". El primer import del Excel ya no copia serie, placas, póliza
  ni renglones al cliente, ni deja notas "⚠ Revisar": eso vive en carros y pólizas. Se borraron los 4
  "Chat de prueba". Migración `20261203120000_drop_old_bot.sql` (tabla `messages`, columnas del bot
  viejo y copias del Excel en `contacts`, notas "⚠ Revisar"): **sin aplicar**. Se aplica después de
  publicar este código; la versión de `main` todavía lee esas columnas.

## Datos de César que ya están

- **Rellenado desde el Excel:** los 428 clientes importados se completan con el mismo Excel. A cada fila la encuentra por su clave de importación.
  - Cada fila se vuelve una póliza.
  - Las series iguales se vuelven un solo carro.
  - El contratante es la persona de la fila.
- **Grupos automáticos:** cada teléfono compartido forma un grupo (11 grupos). La persona principal es quien tiene el teléfono.
- **Personas nombradas:** las 4 filas que nombran a un conductor o asegurado agregan a esa persona al grupo, con su rol.
- **Fila GNP 525** (sin nombre): queda como póliza sin contratante, con aviso, y deja de ser un cliente.
- **Datos calculables:**
  - del RFC: tipo de persona y fecha de nacimiento;
  - del código postal: estado y municipio, cuando no venían.

## Estado (2026-12-01)

- **Paso 1 hecho en producción:**
  - migración `20261202130000_crm_people_cars_policies.sql` aplicada;
  - cartera de César escrita: 547 pólizas, 496 carros, 427 personas completadas, 12 grupos;
  - verificación con 0 diferencias.
- **Pasos 2 a 7 hechos (2026-12-02):**
  - migración `20261202140000_portfolio_edits.sql`;
  - la ficha tiene "Resumen" y "Más información";
  - edición con ventana + confirmar (`edit_portfolio_field`), grupos (`set_group`), agregar carro, póliza o persona (`portfolio_add`);
  - "Datos para GNP" en Ajustes;
  - "ver como" con edición: cada cambio queda en `field_changes` a nombre de quien lo hizo;
  - la búsqueda también encuentra por serie, placas y póliza de cualquier carro.
- **"Ver como" igual al portal del agente (2026-12-02):**

  ```
  /admin/ver/<agente>/          (layout: AppShell con viewAs + "Regresar a admin")
    clientes   casos/<id>   ajustes
        │           │          │
        └── mismos componentes que /clientes, /clientes/casos/<id>, /ajustes
  ```

  - misma barra izquierda (nombre, menú, estado del asistente) y mismas páginas; arriba, un botón para regresar a `/admin`;
  - la lista lee por `/api/admin/ver/<agente>/clientes` con la llave de servicio, solo para admins;
  - expedientes y estado del asistente: `admin_portal_read` (migración `20261202160000`) lee las vistas `portal_api` como las ve el agente; solo lectura, sin correcciones ni controles;
  - migración `20261202150000`: `agent_portfolio_matches` y `agent_insurers` reciben el agente; para un agente con sesión, RLS sigue limitando a sus filas;
  - se edita: personas, carros, pólizas, grupos y "Datos para GNP" (quedan a nombre del admin); no se edita: tipo, etapa, seguimiento, nombre del agente, WhatsApp ni el asistente.
- **El importador de contactos** ya no crea un cliente por una fila sin nombre.

Uso, desde `web/` y con las credenciales en un archivo env:

```bash
node src/lib/excel-import/portfolio-cli.ts analyze --file <xlsx> --agent -              # sin base, solo conteos
node --env-file=.env.local src/lib/excel-import/portfolio-cli.ts apply    --file <xlsx> --agent <uuid> [--confirm]
node --env-file=.env.local src/lib/excel-import/portfolio-cli.ts verify   --file <xlsx> --agent <uuid>
node --env-file=.env.local src/lib/excel-import/portfolio-cli.ts rollback --file <xlsx> --agent <uuid> [--confirm]
```

`apply` sin `--confirm` hace la importación completa en producción y la deshace sola. `rollback` se niega
si alguien ya editó algo de lo importado.

## Orden de construcción

1. Tablas y rellenado de los datos de César (con ensayo, verificación y vuelta atrás).
2. Ficha de 3 pestañas (lectura), tabla con "+N" y búsqueda por serie, placas y póliza de todos los carros.
3. Ventana de edición, historial y avisos (RFC sin homoclave, serie incompleta, "para cotizar falta").
4. Grupos: agregar integrante (existente o nuevo), sacar, hacer principal.
5. Agregar persona, carro y póliza.
6. Ajustes de GNP de César.
7. Admin "ver como" con edición, registrando quién hizo cada cambio.

## Por atender (2026-12-02)

Pestaña de la lista de clientes con las conversaciones del bot que necesitan a César, la que más lleva esperando primero.

| Filtro | Cuándo |
|---|---|
| Te busca | el cliente pidió una persona o reportó un siniestro |
| Por cotizar | el bot ya juntó todos los datos |
| Bot en pausa | nadie le contesta mientras el bot está pausado |

- Cada conversación se junta con el cliente que tiene el mismo teléfono (últimos 10 dígitos); si no hay, se crea como prospecto sin nombre.
- Al abrir un cliente desde ahí, la ficha abre en "WhatsApp", donde César contesta. WhatsApp también muestra las conversaciones con el teléfono del cliente, no solo las ligadas a mano.
- Código: `lib/crm/attention.ts`, `lib/crm/attention-reasons.ts`.
