# Importar el Excel de un agente

Sube la cartera de un agente (por ejemplo `BASE AUTOS 2026.xlsx` de César) a su agenda, `public.contacts`.

```
Excel ──► leer columnas por encabezado ──► agrupar por persona ──► 1 contacto por persona
                                                                  ├─ columnas: póliza principal, RFC, serie, placas
                                                                  ├─ data: cada fila completa como texto
                                                                  └─ "⚠ Revisar": lo que se ve raro (no se corrige)
```

## Reglas

- **No se pierde nada.** Cada celda con valor termina en un contacto o en la cuenta de relleno (numeración,
  marcas de sección, fórmulas sobre filas vacías, plantilla). Si la suma no cuadra, el script se detiene.
- **Tarjetas.** Número, vencimiento y CVV se borran (`[tarjeta eliminada]`); el resto de la nota queda.
- **Misma persona:** mismo RFC válido, o mismo nombre completo y teléfono (un RFC escrito de dos formas).
- **Teléfono compartido:** queda en quien tiene la póliza más reciente; los demás sin teléfono y con nota.
- **Aseguradora:** cada hoja del Excel es una aseguradora (QUALITAS se guarda como "Quálitas").
  Va a `contacts.insurers` (migración `20261202120000_contacts_insurers.sql`). La lista de clientes
  filtra por ella en Filtros → Aseguradora; las opciones salen de los datos, así que una aseguradora nueva
  aparece sola.
- **Sin teléfono:** `wa_id` vacío (migración `20261201120000_contacts_optional_wa_id.sql`); la lista dice
  "Sin teléfono" y la búsqueda sigue funcionando.
- **Nunca sobrescribe** un contacto existente. Volver a correr no duplica. Todo entra en una sola petición:
  o entra todo, o nada.

## Uso

Desde `web/`, con las credenciales en un archivo env (nunca en el comando):

```bash
node src/lib/excel-import/cli.ts analyze  --file <xlsx> --agent - --out <carpeta privada>
node --env-file=.env.local src/lib/excel-import/cli.ts apply    --file <xlsx> --agent <uuid> --out <carpeta privada>
node --env-file=.env.local src/lib/excel-import/cli.ts apply    ... --confirm   # escribe
node --env-file=.env.local src/lib/excel-import/cli.ts verify   ...             # compara campo por campo
node --env-file=.env.local src/lib/excel-import/cli.ts rollback ... [--confirm] # borra solo lo no tocado
```

La terminal solo muestra conteos. Los nombres van a `<carpeta privada>/revision.md` (permisos 600).
El Excel y esa carpeta nunca entran al repositorio.

## Ver la cuenta como el agente

```
/admin ──► "Ver una cuenta" (lista de cuentas) ──► /admin/ver/<agentId>  (solo lectura)
       └─► "Administradores" ──► dueño: "Hacer admin" / "Quitar"
```

- **Dueños:** ids en `ADMIN_USER_IDS` (variable de servidor, separados por coma). Ven cuentas y nombran
  o quitan admins.
- **Admins:** filas de `public.portal_admins` (migración `20261201130000_portal_admins.sql`). Solo ven.
- Todos entran con su propia sesión y MFA. Nadie más ve `/admin` (404).
- Cada vista y cada cambio de admins queda en el log (`admin_view_as`, `admin_granted`, `admin_revoked`).
  No usa la contraseña ni la sesión del agente.
