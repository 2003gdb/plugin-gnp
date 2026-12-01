# Portal integrado con el motor

Entrega preparada para `develop` de `2003gdb/plugin-gnp`; publicación consultable en la rama de GitHub. Deriva de
[`insurance-agent-platform@5468c2f`](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1/apps/web), cuyo runtime de integración está identificado como
`0045f8c`. La interfaz original de Carlos procede de `98a4a936`; la integración previa `911e599`
conserva su historia en el repositorio canónico.

La adaptación utiliza npm workspaces dentro de esta carpeta. `packages/contracts` y `packages/spec`
incluyen las 20 fuentes TypeScript de runtime canónicas necesarias para los contratos y schemas.
No incluyen el motor, el backend ni su worker. Las fuentes canónicas y las adaptaciones de empaquetado
se deben distinguir en el recibo de entrega.

## Instalar y comprobar

Con Node.js 26.13.0, desde `web/`:

```bash
npm ci
cp .env.example .env.local
# Completar las variables del entorno local propio antes de abrir la aplicación.
npm run dev
```

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

No se necesita pnpm ni el árbol `apps/` del monorepo para estos comandos. El
[recibo standalone](../docs/portal/integration-verification.json) registra sus resultados: 303 pruebas
en 42 archivos, tipos, lint, build y siete comprobaciones HTTP, con sus límites explícitos. La evidencia del runtime `0045f8c` pertenece
al [ensayo de origen](https://github.com/eamorales-ETE/insurance-agent-platform/blob/5468c2f7991a66228e7dc260cc8fee50dd680bc1/docs/00-planning/conversational-delivery/frontend-integration-verification.json);
no acredita por sí sola la instalación npm, un backend remoto ni esta entrega a `develop`.

## Qué ofrece la interfaz

La agenda conserva como editables solo nombre en agenda, relación comercial, ramos de interés y
próximo contacto. Su guardado exige propietario, MFA y revisión `updated_at`; un conflicto conserva el
borrador y pide recargar. RFC, datos del vehículo, etapa, póliza y JSON anteriores son históricos de
solo lectura. El perfil mantiene el alta nombre/tipo de agente, sin restaurar la página pública.

Expedientes permite elegir un caso, leer sujetos y versiones, y solicitar correcciones mediante el
catálogo del backend. Envíos, toma/devolución y encendido general usan acciones del motor y su outbox.
Cambiar de pestaña conserva el editor y sus solicitudes mientras la ficha siga abierta.

El simulador y el puente Jotform anteriores responden 410. `/api/kapso/webhook` es únicamente un relay
de bytes Meta firmados al receptor central; no ejecuta SimpleBot ni traduce el formato nativo de Kapso.
Conectar un número no instala automáticamente su receptor central.

## Configuración necesaria

La configuración se describe en [`.env.example`](.env.example). Los secretos se guardan fuera de Git.
`PORTAL_BACKEND_URL` y el bypass opcional son solo de servidor. Sin backend, Auth con claims/MFA y
vistas autorizadas, copiar esta interfaz no deja operativas las acciones del motor.

La [guía de integración](../docs/portal/backend-integration.md) reúne los prerrequisitos, las rutas HTTP,
la matriz de autoridad y los límites de publicación. El [protocolo SQL local](supabase/README.md)
conserva las diez migraciones web y su manifiesto sin alterar las fuentes aplicadas.

La regla de Vercel para `develop` impide su despliegue Git automático y conserva el comportamiento de
`main` de Carlos. La revisión y el PR `develop` → `main` corresponden a Carlos; desplegar o actualizar
Supabase requiere coordinación aparte. Esta documentación no ejecuta ni habilita esos pasos.
