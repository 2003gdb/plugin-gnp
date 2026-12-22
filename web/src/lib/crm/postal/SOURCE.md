# SEPOMEX postal code catalog

Source: Correos de México, _Catálogo Nacional de Códigos Postales_, "Descarga" page
(`correosdemexico.gob.mx/SSLServicios/ConsultaCP/CodigoPostal_Exportar.aspx`), all states, txt format.

Downloaded 2026-12-21: `CPdescargatxt.zip` (2.2 MB), holding `CPdescarga.txt` (15.8 MB, Latin-1,
159,634 rows, 31,846 postal codes). SHA-256 of the txt:
`be3a25dc9d04dd3360cd9dd679461ba6a1887f1927a7ddf9e4709ba6d15ad9a7`.

License: the file's first line says it is free for private use, not for sale or redistribution. The
owner decided on 2026-12-21 to use it in the app as private, non-commercial use (product-goal).

## What the app keeps

`public/cp/2026-12-21/NN.json` (folder = download date), one file per 2-digit prefix (96 files, 3.6 MB in total, largest 115 KB):

```
{ "06000": ["Cuauhtémoc", "Centro (Área 1)"], ... }    postal code → [municipality, ...colonies]
```

```
document read ──▶ postal code ──▶ /cp/2026-12-21/06.json ──▶ colony or municipality fits? ──▶ confirmed
                                                    no ──▶ review
```

Rebuild from `web/`: `node scripts/build-postal-catalog.mjs /path/to/CPdescarga.txt YYYY-MM-DD`, then
set `CATALOG_VERSION` in `catalog.ts` to that date. Browsers keep each file for a year (`next.config.ts`),
so a new download must get a new folder. The downloaded txt never goes in the repo.
