# Catálogo de nombres de pila de CDMX

La fuente es la Dirección General del Registro Civil de la Ciudad de México, *Nombres registrados en actas del Registro Civil*, recurso **Nombres registrados (completa)**. El portal indica la licencia CC BY 4.0. El catálogo de este repositorio es una adaptación. [Ficha y licencia](https://datos.cdmx.gob.mx/dataset/nombres-registrados-en-actas-del-registro-civil) · [CSV original](https://datos.cdmx.gob.mx/dataset/9b7274b1-921a-430c-8c24-bb179928807a/resource/7f31d33b-45b2-46c4-8801-22aa0261a6dd/download/7f31d33b-45b2-46c4-8801-22aa0261a6dd.csv)

El archivo consultado el 18 de diciembre de 2026 contiene datos de 2000 a 2023 por año, con columnas `fecha,anio,sexo,nombre,personas`. SHA-256 del CSV: `50daebd126e9c5d3c2c64391394a25ccf57792aa55a5482459976161ef8d32bd`.

Desde `web/`, ejecuta `node scripts/build-gender-catalog.mjs /ruta/al/archivo.csv` para regenerar `cdmx.json`. El generador valida el formato y exige revisar cambios que lleven el catálogo por encima de 110 KB. Vuelve a generarlo si cambian los umbrales de `rules.ts`.

Se suman las personas de todos los años por nombre. El total incluye los registros con sexo sin especificar (`NA`). Para ofrecer una sugerencia se requieren al menos 100 registros y una proporción del 95 % o mayor para uno de los dos valores. La instantánea tiene 2 421 nombres con sugerencia y 8 783 pendientes. Los pendientes se conservan para que una consulta externa no sustituya una señal local insuficiente.

La fuente separa los nombres compuestos. La cobertura corresponde a CDMX y a las generaciones incluidas en el CSV. Solo se utiliza un nombre de pila que ya esté separado de los apellidos. La sugerencia describe una frecuencia en esta fuente y solo se guarda la elección del agente.

Ajustes encima del catálogo (en `cdmx.ts`): la fuente cuenta por separado cada parte de un nombre compuesto, así que "María José" deja a JOSE como dudoso. Por eso JOSE cuenta como masculino y MA (María abreviada) como femenino. En un nombre compuesto manda el primer nombre (José María, María José). Los nombres que en México se ponen de segundo a ambos géneros (María, José, Jesús, Guadalupe, Carmen…) no cuentan después del primero. Si otro nombre es del género contrario ("Gary Yoselin"), no hay sugerencia.

La tabla `public.given_names` (migración `20261219140000`) copia los grupos claros de `cdmx.json` con esos dos ajustes. Si se regenera `cdmx.json`, hay que regenerar también esa tabla en una migración nueva.
