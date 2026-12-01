# Portal de seguros · entrega para `develop`

Adaptación del portal integrado con el motor para `2003gdb/plugin-gnp`, conservando el diseño de Carlos.
La fuente es [`insurance-agent-platform@5468c2f`](https://github.com/eamorales-ETE/insurance-agent-platform/tree/5468c2f7991a66228e7dc260cc8fee50dd680bc1); su runtime integrado fue verificado en
[`0045f8c`](https://github.com/eamorales-ETE/insurance-agent-platform/commit/0045f8c7709c6225c38b1af083f37cfa57dfc576).
La entrega está dirigida a `develop`; el estado de esa rama en GitHub acredita su publicación. No representa un despliegue ni una
actualización de Supabase o WhatsApp.

El portal conserva tabla, filtros, búsqueda, ficha lateral y autoguardado de la agenda. La pestaña
Expedientes selecciona un caso explícito y trabaja con sus sujetos, historial y acciones del motor.
Los datos anteriores permanecen visibles con su origen; no se importan ni se convierten en hechos
canónicos por copiar esta carpeta.

## Desarrollo local

Requiere Node.js 26.13.0. La aplicación y sus workspaces npm viven dentro de `web/`:

```bash
cd web
npm ci
cp .env.example .env.local
# Completar únicamente la configuración del entorno local propio.
npm run dev
```

Los paquetes locales de contratos y schemas están en `web/packages/contracts` y `web/packages/spec`.
Copiar `web` no instala el backend, sus roles y vistas, el hook de Auth ni el worker. Para consultar o
operar expedientes se necesitan los [prerrequisitos de integración](docs/portal/backend-integration.md).
Arrancar solo Supabase web instala el esquema anterior de la agenda, no el motor.

Comandos de comprobación desde `web/`:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

El [recibo standalone](docs/portal/integration-verification.json) registra instalación limpia, 303 pruebas en 42 archivos, tipos, lint, build y siete comprobaciones HTTP. Declara sus límites, incluida la sustitución de fuente durante el build.
Las pruebas históricas del monorepo no se presentan como ejecuciones de este paquete.

## Documentación y publicación

- [Portal y comandos locales](web/README.md).
- [Integración, configuración y autoridad de los campos](docs/portal/backend-integration.md).
- [Historia SQL y tipos](web/supabase/README.md).
- [Documentación histórica y decisiones del portal](docs/portal/README.md).

Esta entrega se dirige únicamente a `develop`. La guarda Git de Vercel para esa rama evita su
publicación automática; no cambia el comportamiento automático de `main` que mantiene Carlos.
Carlos revisará la entrega y preparará el PR `develop` → `main`. El agente no crea ese PR ni fusiona
`main`. Despliegue, migraciones y coordinación de servicios remotos siguen como trabajo separado.
