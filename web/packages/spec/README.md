# @insurance-agent-platform/spec

Instantánea de los esquemas compartidos de `insurance-agent-platform`, commit
`cb048c8a8d282bf5b56f3f83924c0734265b529e`. Las fuentes TypeScript productivas se
conservan sin cambios de comportamiento; los manifiestos privados `0.0.0` permiten
resolverlas dentro del workspace npm de `web/`, sin publicarlas.

Incluye únicamente la entrada principal y los esquemas. No incluye el cargador
`spec/loader`, la especificación normativa ni un export generado. El frontend
recibe el catálogo vigente del backend mediante el contrato validado.

Las pruebas canónicas de estos esquemas siguen en el repositorio de origen.
`npm test`, desde `web/`, ejecuta sólo las pruebas del frontend y falla si se omite
una prueba; no acredita el motor, la base ni servicios reales.
