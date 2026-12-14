# Entorno local (todo en Docker)

Sirve para probar cambios con una base de datos local, sin tocar producción.
Todo es local. No usa datos reales a menos que tú subas archivos.

```
 Tu navegador ──► http://localhost:3000 ──► contenedor "web" (next dev)
                                                   │
                                                   ▼
                              Supabase local (Docker, 127.0.0.1:55321)
                              ├─ Postgres (migraciones de web/supabase)
                              ├─ Auth, API (PostgREST), Storage
                              └─ Studio :55323 · Correos :55324
```

## Comandos (desde `web/`)

| Qué | Comando |
|---|---|
| Levantar todo | `scripts/local-up.sh` |
| Borrar la base y empezar de cero | `scripts/local-reset.sh` |
| Apagar | `scripts/local-down.sh` |

`local-up.sh` es repetible: no duplica nada.

- App: http://localhost:3000 (si el 3000 está ocupado usa 3100 y lo dice).
- Agente de prueba: `agente.local@example.test` / `prueba-local-123` (solo local).
- Trae 3 clientes y 3 pólizas inventadas (`web/supabase/local/demo-data.sql`).

## Qué hace cada pieza

- `supabase/seed.sql`: crea el esquema vacío `portal_api`. En producción lo crea el
  repo del servidor; sin él, la API local no arranca. `db push` nunca corre este archivo.
- `scripts/local-up.sh`: arranca Supabase, escribe `.env.docker.local` (ignorado por git),
  crea el agente de prueba y levanta el contenedor.
- `Dockerfile.dev` + `docker-compose.local.yml`: `next dev` con el repo montado.
  Los `.env.local` reales de la carpeta se ocultan dentro del contenedor.

## Probar con archivos reales

Entra con el agente de prueba, ve a Clientes y sube los archivos de Quálitas o GNP.
Los datos quedan solo en la base local. No subas esos archivos al repo.

## Qué no funciona local

- WhatsApp / Kapso y el motor (`PORTAL_BACKEND_URL` vacío): sin mensajes ni expedientes.
- «Ver como» y /admin (piden segundo factor; está pausado).
- OCR de fotos: el navegador lo hace, pero no se probó aquí.
- Edge functions, imágenes y logs de Supabase: apagados.

## Subir a producción

Solo las migraciones de `web/supabase/migrations`. `seed.sql`, `local/` y los scripts
`local-*` no se aplican en producción.
