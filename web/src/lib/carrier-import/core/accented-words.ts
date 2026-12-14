// Spanish words with Á É Í Ó Ú Ñ Ü seen in Mexican names, surnames and addresses. Used only to rebuild
// a letter an insurer's file lost (stored as U+FFFD); a word not listed is left as is.
// Uppercase, one word per entry, standard spellings only. Add words when a real file shows one missing.
export const ACCENTED_WORDS: readonly string[] = [
  // Given names
  'MARÍA', 'JOSÉ', 'JESÚS', 'ÁNGEL', 'ÁNGELES', 'ÁNGELA', 'RAÚL', 'RAMÓN', 'RUBÉN', 'SIMÓN',
  'ANDRÉS', 'NICOLÁS', 'TOMÁS', 'MATÍAS', 'JOAQUÍN', 'MARTÍN', 'AGUSTÍN', 'FERMÍN', 'BENJAMÍN',
  'EFRÉN', 'GERMÁN', 'HERNÁN', 'JULIÁN', 'ADRIÁN', 'DAMIÁN', 'SEBASTIÁN', 'CRISTIÁN', 'FABIÁN',
  'IVÁN', 'MOISÉS', 'ISAÍAS', 'ELÍAS', 'TOBÍAS', 'ASUNCIÓN', 'CONCEPCIÓN', 'ENCARNACIÓN',
  'ASCENCIÓN', 'ASCENSIÓN', 'BÁRBARA', 'MÓNICA', 'VERÓNICA', 'ANGÉLICA', 'ÉRIKA', 'ÉRICA', 'NOÉ',
  'NOEMÍ', 'NOHEMÍ', 'INÉS', 'BELÉN', 'LUCÍA', 'SOFÍA', 'ROCÍO', 'ZOÉ', 'DÉBORA', 'ÓSCAR', 'HÉCTOR',
  'VÍCTOR', 'NÉSTOR', 'CÉSAR', 'ÉDGAR', 'FÉLIX', 'DARÍO', 'CRISTÓBAL', 'ANÍBAL', 'EFRAÍN', 'SAÚL',
  'JAZMÍN', 'YAZMÍN', 'MARLÉN', 'ROSALÍA', 'AMÉRICA', 'XÓCHITL', 'CUAUHTÉMOC', 'ÁLVARO', 'ROMÁN',
  'ÚRSULA', 'JOSUÉ', 'LEÓN', 'ELOÍSA', 'NAHÚM', 'ABIGAÍL', 'MAGALÍ', 'NAYELÍ', 'ANAHÍ', 'ARACELÍ',
  'GÉNESIS', 'ESTÉFANI', 'ESTÉFANY',
  // Surnames
  'PÉREZ', 'GONZÁLEZ', 'HERNÁNDEZ', 'MARTÍNEZ', 'RODRÍGUEZ', 'SÁNCHEZ', 'RAMÍREZ', 'GÓMEZ', 'DÍAZ',
  'LÓPEZ', 'GARCÍA', 'FERNÁNDEZ', 'JIMÉNEZ', 'VÁZQUEZ', 'VÁSQUEZ', 'ÁLVAREZ', 'GUTIÉRREZ', 'CHÁVEZ',
  'MÉNDEZ', 'NÚÑEZ', 'NUÑEZ', 'MUÑOZ', 'PEÑA', 'IBÁÑEZ', 'YÁÑEZ', 'ORDÓÑEZ', 'MUÑIZ', 'ZÚÑIGA',
  'ZUÑIGA', 'ACUÑA', 'CASTAÑEDA', 'MONTAÑO', 'BRISEÑO', 'PATIÑO', 'TREVIÑO', 'CEDEÑO', 'CARREÑO',
  'OCAÑA', 'NIÑO', 'PIÑA', 'PIÑÓN', 'ESPAÑA', 'OÑATE', 'ARAGÓN', 'RINCÓN', 'CALDERÓN', 'CHACÓN',
  'COLÓN', 'GALÁN', 'GAYTÁN', 'GAITÁN', 'DURÁN', 'BELTRÁN', 'SOLÍS', 'RÍOS', 'RUÍZ', 'ORTÍZ', 'GUZMÁN',
  'NÁJERA', 'MÁRQUEZ', 'VELÁZQUEZ', 'VELÁSQUEZ', 'DOMÍNGUEZ', 'ENRÍQUEZ', 'BENÍTEZ', 'ESTÉVEZ',
  'NARVÁEZ', 'SÁENZ', 'SÁINZ', 'ALCÁNTARA', 'CÁRDENAS', 'CÁZARES', 'LÁZARO', 'ÁVILA', 'ÁVALOS',
  'ÁGUILA', 'ESPÍNDOLA', 'MÉRIDA', 'GÁLVEZ', 'GÁMEZ', 'GÁRATE', 'GARCÉS', 'GALVÁN', 'JUÁREZ',
  'JÁUREGUI', 'MARÍN', 'OLIVÁREZ', 'PÁEZ', 'QUIÑONES', 'QUIÑÓNEZ', 'RENDÓN', 'SALDAÑA', 'SANTAMARÍA',
  'TÉLLEZ', 'VALDÉS', 'VALDÉZ', 'ZÁRATE', 'ARÉVALO', 'ALARCÓN', 'BARRAGÁN', 'CAÑEDO', 'CERÓN',
  'CORTÉS', 'CORTÉZ', 'DÁVILA', 'LIMÓN', 'LUÉVANO', 'MACÍAS', 'MORÁN', 'OBREGÓN', 'PADRÓN', 'QUIRÓZ',
  'QUIRÓS', 'SANTIBÁÑEZ', 'TÁMEZ', 'VILLASEÑOR', 'GUÍZAR', 'LEAÑOS', 'MONTAÑEZ', 'MONDRAGÓN', 'NUÑO',
  'AVIÑA', 'MARIÑO', 'BAÑUELOS', 'ARMENDÁRIZ', 'ECHEVERRÍA', 'MEJÍA',
  'VALADÉZ', 'AYÓN', 'MOGOLLÓN', 'PICÓN',
  // Address words
  'PROLONGACIÓN', 'AMPLIACIÓN', 'SECCIÓN', 'FRACCIÓN', 'HÉROES', 'JARDÍN', 'MÉXICO', 'MICHOACÁN',
  'QUERÉTARO', 'YUCATÁN', 'POTOSÍ', 'TLÁHUAC', 'COYOACÁN', 'ATIZAPÁN', 'NEZAHUALCÓYOTL',
  'CUAUTITLÁN', 'TEOTIHUACÁN', 'PEÑÓN', 'CAÑADA', 'ESTACIÓN', 'CONSTITUCIÓN',
  'REVOLUCIÓN', 'UNIÓN', 'NACIÓN', 'ÁLAMOS', 'PÍO', 'TÉCNICO', 'POLITÉCNICO',
];
