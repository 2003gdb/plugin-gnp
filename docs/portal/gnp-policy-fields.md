# Campos que pide GNP para emitir una póliza de autos

Mapa de cada campo del portal de intermediarios de GNP (Autos), y si ya lo tenemos en la base del portal.
Sirve para decidir qué tiene que capturar el CRM para poder hacer una póliza.

- Fuente: portal de intermediarios GNP, flujo Autos (Cotiza → Elige → Contrata → Compra → Imprime),
  recorrido el 2026-12-01 con una cotización de prueba con datos inventados. Se revisaron Cotiza y
  Contrata completos. Compra (pago) e Imprime no se abrieron.
- Base: tabla `public.contacts` en producción, después de importar el Excel de César (428 clientes).

```
Cotiza ──► Elige paquete ──► Contrata ──► Compra (pago) ──► Imprime
  │                            │
  vehículo, CP, conductor      contratante completo, conductor, beneficiario,
  (fecha nac., género)         serie, motor, placas, coberturas, cobranza
```

## Leyenda de "¿En la base?"

| Marca | Significa |
|---|---|
| ✅ Sí | Columna propia en `contacts` |
| 📄 Texto | Viene del Excel, pero solo como texto dentro de `contacts.data`: se ve, no es campo ni se busca |
| 🔁 Calculable | No está, pero sale de otro dato que sí tenemos |
| ❌ No | No está en la base |

"Excel %" = filas del Excel de César con ese dato (de 547).

## 1. Cotiza

| Campo GNP | Oblig. | ¿En la base? | De dónde / nota |
|---|---|---|---|
| Nombre de negocio | Sí | ❌ No | Opciones: Fuerza Productora Regular Autos, Alta gama, Bianuales, Campaña sector público, Cotizador flotillas, Micronegocio, RC Durango, RC Estatal, RC Morelos… El Excel trae `PRODUCTO` (6 valores); falta saber si equivale |
| Fecha de inicio de vigencia | Sí | ✅ Sí | `policy_start_on`, solo la póliza principal; las demás 📄 `FECHA DE INICIO` (99%) |
| Fecha de término de vigencia | — | 📄 Texto | `FECHA DE FINAL` (99%). GNP pone 1 año sola |
| Procedencia del vehículo | Sí | ❌ No | Residentes, importados, legalizados, fronterizos, antiguos, blindados, clásicos, extranjeros con estancia. Decisión: "Vehículos residentes" por defecto |
| Uso del vehículo | — | 📄 Texto | `USO DE LA UNIDAD` (85%, solo GNP). GNP lo fija en "Particular" |
| Tipo de vehículo | Sí | ❌ No | Automóvil, Camión hasta 1.5 t, Camión hasta 3.5 t, Motocicleta |
| Modelo (año) | Sí | 📄 Texto | `MODELO` (99%) |
| Descripción del vehículo | Sí | 📄 Texto | `DESCRIPCION` (99%), texto libre. GNP usa su catálogo (marca + submarca + versión + transmisión); hay que elegir la opción del catálogo |
| Forma de indemnización | Sí | ❌ No | Vimos "Valor convenido"; otras opciones no se abrieron |
| Valor del vehículo | — | ❌ No | Lo calcula GNP |
| Tipo de persona del contratante | Sí | 🔁 Calculable | Del RFC: 13 caracteres = física, 12 = moral |
| Código postal del contratante | Sí | 📄 Texto | `C.P.` (99%) |
| RFC con homoclave (beneficio "soy cliente") | No | ✅ Sí | `rfc`. 53 clientes sin homoclave |
| Código de cliente GNP | No | ❌ No | |
| Fecha de nacimiento del conductor habitual | Sí | 🔁 Calculable | Del RFC (AAMMDD) si el conductor es el contratante. Si no, ❌ |
| Género del conductor habitual | Sí | ❌ No | Femenino / Masculino |
| Descuentos: Experiencia, Cliente integral, Fidelidad GNP | No | ❌ No | |
| Contacto: nombre completo | No | ✅ Sí | `name` |
| Contacto: correo | No | 📄 Texto | `E-MAIL` (90%) |
| Contacto: tipo de teléfono y teléfono | No | ✅ Sí | `wa_id` (379 clientes); el resto 📄 `TEL.` (91%) |
| Contacto: horario de contacto (desde / hasta) | No | ❌ No | |
| Vía de pago | Sí | ❌ No | Solo "Intermediario" |
| Periodicidad de pago | Sí | 📄 Texto | `FORMA DE PAGO` (99%). Opciones: Anual, Semestral, Trimestral, Mensual |

## 2. Contrata: contratante ("Alta de contratante")

| Campo GNP | Oblig. | ¿En la base? | De dónde / nota |
|---|---|---|---|
| Tipo de persona | Sí | 🔁 Calculable | Del RFC |
| Primer apellido | Sí | 📄 Texto | `PATERNO TIT` (100%). En `name` va junto con el nombre |
| Segundo apellido | No | 📄 Texto | `MATERNO TIT` (100%) |
| Nombre(s) | Sí | 📄 Texto | `NOMBRE TIT` (100%) |
| Fecha de nacimiento | Sí | 🔁 Calculable | Del RFC (persona física) |
| RFC | Sí | ✅ Sí | `rfc` |
| Género | Sí | ❌ No | |
| Nacionalidad | Sí | ❌ No | Por defecto "mexicano" |
| País de nacimiento | No | ❌ No | Por defecto "México" |
| Moral: razón social | Sí | ❌ No | César no tiene personas morales en el Excel |
| Moral: fecha de constitución | Sí | 🔁 Calculable | Del RFC moral |
| Moral: folio mercantil | No | ❌ No | |
| Tipo de domicilio | Sí | ❌ No | Apartado postal, Casa, Fiscal, Oficina |
| Calle | Sí | 📄 Texto | `CALLE Y NO.` (99%), calle y número juntos |
| Número exterior | Sí | 📄 Texto | Dentro de `CALLE Y NO.`; hay que separarlo |
| Número interior | No | 📄 Texto | Dentro de `CALLE Y NO.` |
| Código postal | Sí | 📄 Texto | `C.P.` (99%) |
| País | Sí | ❌ No | Por defecto "México" |
| Entidad federativa | Sí | 🔁 Calculable | Del CP (catálogo SEPOMEX) |
| Municipio / delegación | Sí | 📄 Texto | `MUNICIPIO O ALCALDIA` solo en QUALITAS (15%); el resto 🔁 del CP |
| Colonia | Sí | 📄 Texto | `COLONIA` (99%) |
| Tipo de teléfono | Sí | ❌ No | Celular, Fax, Laboral, Nextel, Particular |
| Lada internacional | Sí | ✅ Sí | 52, dentro de `wa_id` |
| Lada nacional + teléfono | Sí | ✅ Sí | `wa_id` (10 dígitos); hay que separar la lada |
| Correo electrónico | Sí | 📄 Texto | `E-MAIL` (90%) |
| ¿Cargo en gobierno en el último año? (PEP) | Sí | ❌ No | Si es "Sí": dependencia y cargo, ambos obligatorios |
| ¿Agregar datos fiscales? | Sí | ❌ No | |
| Fiscal: RFC | Sí | ✅ Sí | `rfc` |
| Fiscal: nombre / razón social | Sí | ✅ Sí | `name` (tal como está ante el SAT) |
| Fiscal: régimen fiscal | Sí | ❌ No | Catálogo del SAT (arrendamiento, actividad empresarial, etc.) |
| ¿Domicilio fiscal igual al particular? | Sí | ❌ No | Si es "No": otro domicilio |

## 3. Contrata: otras personas

| Campo GNP | Oblig. | ¿En la base? | De dónde / nota |
|---|---|---|---|
| ¿Conductor habitual igual al contratante? | Sí | ❌ No | Por defecto "Sí" |
| Conductor: apellidos, nombre(s), RFC, fecha de nacimiento, género | Sí (si no es el contratante) | 📄 Texto | Solo 4 filas del Excel nombran a otra persona; 72 tienen columnas mezcladas |
| ¿Beneficiario igual al contratante? | Sí | ❌ No | |
| Beneficiario: tipo de persona, apellidos, nombre(s), RFC, fecha de nacimiento, género | Sí (si no es el contratante) | ❌ No | |
| Textos asociados (beneficiario preferente) | No | ❌ No | Catálogo de cláusulas para autos con crédito: Banorte, BBVA, Santander, HSBC, VW Leasing, GM Financial, BMW Financial… |

## 4. Contrata: vehículo, póliza y cobranza

| Campo GNP | Oblig. | ¿En la base? | De dónde / nota |
|---|---|---|---|
| Fecha de inicio de vigencia | Sí | ✅ Sí | `policy_start_on` (solo la principal) |
| Modelo | Sí | 📄 Texto | `MODELO` (99%) |
| Marca | Sí | 📄 Texto | `MARCA` (99%) |
| Submarca | Sí | ❌ No | Va dentro de `DESCRIPCION`; catálogo de GNP |
| Clave de marca | Sí | ❌ No | Clave interna del catálogo de GNP |
| Descripción del vehículo | Sí | 📄 Texto | `DESCRIPCION` (99%) |
| Número de serie | Sí | ✅ Sí | `vin`, solo el carro principal; los demás 📄 `SERIE` (99%). 7 series incompletas, 5 vacías |
| Número de motor | No | 📄 Texto | `MOTOR` (99%) |
| Placas | No | ✅ Sí | `plates`, solo el carro principal; los demás 📄. Sin placas: "PERMISO" |
| Forma de indemnización | Sí | ❌ No | |
| Paquete | Sí | ✅ Sí | Dentro de `coverage` ("paquete · aseguradora · producto"); 📄 `PAQUETE` (99%). Vimos Amplia, Amplia Total, Premium, Esencial |
| Coberturas: suma asegurada y deducible de cada una | Sí | ❌ No | Básicas (daños materiales, cristales, robo total, RC, protección legal, gastos médicos, extensión RC, Club GNP) y ~19 adicionales. El Excel no las trae |
| Descuentos técnicos y de relación comercial | No | ❌ No | Cliente integral, experiencia siniestral, fidelidad, pago único, renovación GNP |
| Referencia externa | No | 📄 Texto | Opción "Póliza antigua GNP" = renovación. 📄 `POLIZA ANTERIOR` (solo QUALITAS) |
| Datos del agente (CUA, contrato, folio, D.A., % distribución, % cesión de comisión) | — | ❌ No | GNP los llena con la cuenta de César |
| Vía de pago | Sí | ❌ No | Solo "Intermediario" |
| Periodicidad de pago | Sí | 📄 Texto | `FORMA DE PAGO` (99%) |
| ¿Requiere autorización especial? | Sí | ❌ No | Por defecto "No" |

## 5. Lo que calcula GNP (resultado)

Se guarda después de emitir; no hace falta para cotizar.

| Campo GNP | ¿En la base? | Del Excel |
|---|---|---|
| Prima neta | 📄 Texto | `PRIMA NETA` (98%) |
| Derecho de póliza | 📄 Texto | `GASTOS` (98%) |
| Recargo por pago fraccionado | 📄 Texto | `REC. POR PAGO FRACC.` (98%) |
| Cesión de comisión | ❌ No | |
| IVA | 📄 Texto | `I.V.A.` (98%) |
| Prima total | 📄 Texto | `PRIMA TOTAL` (98%) |
| Descuentos aplicados | ❌ No | |
| Importe del primer pago / pagos siguientes | 📄 Texto | `RECIBO 1` a `RECIBO 4` (5% o menos) |
| Número de pagos | 📄 Texto | `NO. PAGOS` (99%) |
| Número de póliza | ✅ Sí | `policy_number` (principal); 📄 `POLIZA ACTUAL` (99%) |

## 6. Lo que falta en la base: ¿lo pregunta el bot?

Cruce con la spec de la conversación (`insurance-agent-platform/spec/`, preguntas `Q`, de emisión `E`
y campos de `plugin-fields.md`). "Sí" quiere decir que la spec tiene la pregunta. No se comprobó que el
bot en producción ya la haga: varias reglas de la spec dicen "propuesta, no activada".

| Dato que falta | ¿El bot lo pregunta? | Pregunta de la spec |
|---|---|---|
| Procedencia del vehículo | Sí | Q11, Q49 (`vehiculos.origen`) |
| Tipo de vehículo | Sí | Q03, Q50 |
| Submarca / versión / clave del catálogo | Sí | Q03, Q04 (`vehiculos.clave_catalogo`, por aseguradora) |
| Uso del vehículo | Sí | Q06 y otras (`perfil_uso.uso`) |
| Tipo de persona | Sí | Q05, Q26 |
| Fecha de nacimiento (conductor y contratante) | Sí | Q24, Q25, Q27 |
| Género del conductor | Sí | Q24, Q25 (`personas.sexo_tarificacion`) |
| Género del contratante | Parcial | Solo si también es el conductor |
| ¿Conductor igual al contratante? / otros conductores | Sí | Q23 |
| RFC del conductor | No | La spec pide RFC solo del contratante |
| Razón social (persona moral) | Sí | Q27, E01 |
| Fecha de constitución, folio mercantil (moral) | No | |
| Domicilio completo (tipo, calle, número, colonia, municipio, estado) | Sí | E03 (y Q09 para CP y colonia) |
| Datos fiscales (régimen, uso de CFDI, domicilio fiscal) | Sí | E05 |
| Beneficiario preferente (banco o financiera) | Sí | Q53 (`vehiculos.financiera_id`), Q26 (rol) |
| Datos de otra persona con rol (beneficiario, propietario) | Sí | E01 ("datos legales que faltan de {rol}") |
| Periodicidad de pago | Sí | Q21 |
| Inicio de vigencia deseado | Sí | Q30 |
| Aseguradora actual y vencimiento (renovación) | Sí | Q31 |
| Coberturas adicionales y deducible | Parcial | Q32, Q36 y bloque 05: lo que el cliente quiere; la tabla final la da el paquete de GNP |
| Forma de indemnización (valor convenido / comercial / factura) | Parcial | Q52 (factura, solo auto nuevo) y reglas RP08, RP09; no hay pregunta directa |
| Nacionalidad | No | |
| País de nacimiento | No | |
| Cargo en gobierno (PEP), dependencia y cargo | No | |
| Tipo de teléfono | No | El WhatsApp se puede tomar como "Celular" |
| Horario de contacto | No | Opcional en GNP |

**No son datos del cliente.** Los decide César en el portal y el bot no debe preguntarlos:
- nombre de negocio;
- vía de pago;
- descuentos GNP;
- autorización especial;
- datos del agente;
- código de cliente GNP (GNP lo busca por RFC).

## Resumen

- **Para cotizar** (paso 1), GNP pide 12 datos obligatorios. Los que no tenemos:
  - procedencia ("residentes" por defecto);
  - tipo de vehículo;
  - género del conductor;
  - forma de indemnización;
  - nombre de negocio;
  - vía de pago (solo hay una opción, "Intermediario").

  Se pueden calcular del RFC: tipo de persona y fecha de nacimiento.
- **Para emitir** (Contrata), además faltan:
  - género;
  - nacionalidad;
  - tipo de domicilio;
  - número exterior separado de la calle;
  - entidad federativa (se calcula del CP);
  - tipo de teléfono;
  - pregunta de PEP;
  - régimen fiscal;
  - conductor y beneficiario cuando no son el contratante;
  - submarca y clave del catálogo de GNP;
  - coberturas.
- **Mucho ya está en el Excel, pero solo como texto** (📄): apellidos separados, CP, colonia, calle, correo, marca, modelo, motor, primas.
  Para usarlos hay que volverlos campos.
- **Pagos** (paso Compra): no se abrió. El portal nunca guarda datos de tarjeta.
