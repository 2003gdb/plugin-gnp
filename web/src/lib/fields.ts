// Field catalog. Single source of truth for:
//  - what the CRM stores for each client and vehicle
//  - how Excel column headers are recognised on import
//  - how the extension finds the matching input on the GNP portal
// The extension downloads this list from /api/ext/campos, so changing labels
// here does not require a new extension build.

export type Entity = "cliente" | "vehiculo";
export type FieldType = "text" | "date" | "select" | "email" | "phone" | "number";

export type FieldDef = {
  key: string;
  entity: Entity;
  group: string;
  label: string;
  type: FieldType;
  /** Header names that usually mean this field in an Excel file. Lowercase, no accents. */
  excelAliases: string[];
  /** Labels this field usually has on an insurance web form. */
  formLabels: string[];
  /** Fixed choices, when the field is a closed list. */
  options?: string[];
  /** Other ways the portal may write each option (canonical option -> aliases). */
  valueAliases?: Record<string, string[]>;
  /** Needed to quote an auto policy. Used for the "ready to quote" checklist. */
  requiredForQuote?: boolean;
  /** Needed later to issue the policy. */
  requiredForPolicy?: boolean;
};

export const ESTADOS_MX = [
  "Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua",
  "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero",
  "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla",
  "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas",
  "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas",
];

export const FIELDS: FieldDef[] = [
  // ---------- Cliente: datos personales ----------
  {
    key: "tipoPersona", entity: "cliente", group: "Datos personales", label: "Tipo de persona", type: "select",
    options: ["Física", "Moral"],
    valueAliases: { "Física": ["fisica", "persona fisica", "pf"], "Moral": ["moral", "persona moral", "pm", "empresa"] },
    excelAliases: ["tipo de persona", "tipo persona", "persona", "regimen"],
    formLabels: ["tipo de persona", "persona", "tipo persona", "regimen fiscal"],
  },
  {
    key: "nombre", entity: "cliente", group: "Datos personales", label: "Nombre(s)", type: "text",
    excelAliases: ["nombre", "nombres", "nombre s", "primer nombre", "name", "first name"],
    formLabels: ["nombre", "nombres", "nombre s", "nombre del contratante", "nombre del asegurado"],
    requiredForQuote: true,
  },
  {
    key: "apellidoPaterno", entity: "cliente", group: "Datos personales", label: "Apellido paterno", type: "text",
    excelAliases: ["apellido paterno", "paterno", "ap paterno", "a paterno", "primer apellido", "apellido 1", "apellido1", "apellido", "last name"],
    formLabels: ["apellido paterno", "primer apellido", "paterno", "ap paterno"],
    requiredForQuote: true,
  },
  {
    key: "apellidoMaterno", entity: "cliente", group: "Datos personales", label: "Apellido materno", type: "text",
    excelAliases: ["apellido materno", "materno", "ap materno", "a materno", "segundo apellido", "apellido 2", "apellido2"],
    formLabels: ["apellido materno", "segundo apellido", "materno", "ap materno"],
  },
  {
    key: "fechaNacimiento", entity: "cliente", group: "Datos personales", label: "Fecha de nacimiento", type: "date",
    excelAliases: ["fecha de nacimiento", "fecha nacimiento", "nacimiento", "f nacimiento", "fec nac", "fecha nac", "cumpleanos", "birthdate", "dob"],
    formLabels: ["fecha de nacimiento", "nacimiento", "fecha nacimiento"],
    requiredForQuote: true,
  },
  {
    key: "sexo", entity: "cliente", group: "Datos personales", label: "Sexo", type: "select",
    options: ["Masculino", "Femenino"],
    valueAliases: { "Masculino": ["masculino", "hombre", "h", "male"], "Femenino": ["femenino", "mujer", "f", "female"] },
    excelAliases: ["sexo", "genero", "gender", "sex"],
    formLabels: ["sexo", "genero"],
    requiredForQuote: true,
  },
  {
    key: "estadoCivil", entity: "cliente", group: "Datos personales", label: "Estado civil", type: "select",
    options: ["Soltero", "Casado", "Unión libre", "Divorciado", "Viudo"],
    valueAliases: {
      "Soltero": ["soltero", "soltera"], "Casado": ["casado", "casada"], "Unión libre": ["union libre"],
      "Divorciado": ["divorciado", "divorciada"], "Viudo": ["viudo", "viuda"],
    },
    excelAliases: ["estado civil", "edo civil", "civil"],
    formLabels: ["estado civil"],
  },
  {
    key: "rfc", entity: "cliente", group: "Datos personales", label: "RFC", type: "text",
    excelAliases: ["rfc", "r f c", "registro federal de contribuyentes"],
    formLabels: ["rfc", "r f c"],
    requiredForPolicy: true,
  },
  {
    key: "curp", entity: "cliente", group: "Datos personales", label: "CURP", type: "text",
    excelAliases: ["curp", "c u r p"],
    formLabels: ["curp"],
  },
  {
    key: "ocupacion", entity: "cliente", group: "Datos personales", label: "Ocupación", type: "text",
    excelAliases: ["ocupacion", "profesion", "giro", "actividad"],
    formLabels: ["ocupacion", "profesion", "actividad"],
  },
  // ---------- Cliente: contacto ----------
  {
    key: "email", entity: "cliente", group: "Contacto", label: "Correo electrónico", type: "email",
    excelAliases: ["correo", "correo electronico", "email", "e mail", "mail"],
    formLabels: ["correo electronico", "correo", "email", "e mail"],
    requiredForPolicy: true,
  },
  {
    key: "telefono", entity: "cliente", group: "Contacto", label: "Teléfono", type: "phone",
    excelAliases: ["telefono", "tel", "celular", "cel", "movil", "whatsapp", "telefono celular", "telefono movil", "phone", "numero de telefono"],
    formLabels: ["telefono", "celular", "telefono celular", "telefono movil", "numero telefonico"],
    requiredForPolicy: true,
  },
  // ---------- Cliente: domicilio ----------
  {
    key: "codigoPostal", entity: "cliente", group: "Domicilio", label: "Código postal", type: "text",
    excelAliases: ["codigo postal", "cp", "c p", "postal", "zip", "zip code"],
    formLabels: ["codigo postal", "c p", "cp"],
    requiredForQuote: true,
  },
  {
    key: "estado", entity: "cliente", group: "Domicilio", label: "Estado", type: "select",
    options: ESTADOS_MX,
    valueAliases: {
      "Ciudad de México": ["cdmx", "ciudad de mexico", "distrito federal", "df", "mexico df"],
      "Estado de México": ["estado de mexico", "edomex", "edo mex", "edo de mexico", "mexico"],
      "Coahuila": ["coahuila de zaragoza"], "Michoacán": ["michoacan de ocampo"], "Veracruz": ["veracruz de ignacio de la llave"],
    },
    excelAliases: ["estado", "entidad", "entidad federativa", "edo"],
    formLabels: ["estado", "entidad", "entidad federativa"],
  },
  {
    key: "municipio", entity: "cliente", group: "Domicilio", label: "Municipio / Alcaldía", type: "text",
    excelAliases: ["municipio", "alcaldia", "delegacion", "del mun", "ciudad", "poblacion"],
    formLabels: ["municipio", "alcaldia", "delegacion", "municipio alcaldia", "delegacion municipio"],
  },
  {
    key: "colonia", entity: "cliente", group: "Domicilio", label: "Colonia", type: "text",
    excelAliases: ["colonia", "col", "asentamiento", "fraccionamiento"],
    formLabels: ["colonia", "asentamiento"],
  },
  {
    key: "calle", entity: "cliente", group: "Domicilio", label: "Calle", type: "text",
    excelAliases: ["calle", "street", "vialidad"],
    formLabels: ["calle"],
    requiredForPolicy: true,
  },
  {
    key: "numeroExterior", entity: "cliente", group: "Domicilio", label: "Número exterior", type: "text",
    excelAliases: ["numero exterior", "num exterior", "no exterior", "num ext", "no ext", "n ext", "exterior", "numero"],
    formLabels: ["numero exterior", "no exterior", "num exterior", "exterior"],
    requiredForPolicy: true,
  },
  {
    key: "numeroInterior", entity: "cliente", group: "Domicilio", label: "Número interior", type: "text",
    excelAliases: ["numero interior", "num interior", "no interior", "num int", "no int", "n int", "interior", "depto", "departamento"],
    formLabels: ["numero interior", "no interior", "num interior", "interior"],
  },
  // ---------- Vehículo ----------
  {
    key: "marca", entity: "vehiculo", group: "Vehículo", label: "Marca", type: "text",
    excelAliases: ["marca", "armadora", "fabricante", "brand", "make"],
    formLabels: ["marca"],
    requiredForQuote: true,
  },
  {
    key: "modelo", entity: "vehiculo", group: "Vehículo", label: "Submarca / Modelo", type: "text",
    excelAliases: ["submarca", "sub marca", "linea", "modelo del auto", "tipo de auto", "model", "modelo"],
    formLabels: ["submarca", "sub marca", "tipo", "linea", "modelo"],
    requiredForQuote: true,
  },
  {
    key: "anio", entity: "vehiculo", group: "Vehículo", label: "Año (modelo)", type: "number",
    excelAliases: ["ano", "anio", "ano modelo", "modelo ano", "year", "ano del vehiculo", "modelo"],
    formLabels: ["ano", "modelo", "ano modelo", "año"],
    requiredForQuote: true,
  },
  {
    key: "version", entity: "vehiculo", group: "Vehículo", label: "Versión / Descripción", type: "text",
    excelAliases: ["version", "descripcion", "descripcion del vehiculo", "equipamiento", "trim", "version del vehiculo"],
    formLabels: ["version", "descripcion", "descripcion del vehiculo"],
    requiredForQuote: true,
  },
  {
    key: "uso", entity: "vehiculo", group: "Vehículo", label: "Uso", type: "select",
    options: ["Particular", "Comercial", "Servicio público", "Plataforma digital"],
    valueAliases: {
      "Particular": ["particular", "privado", "personal"], "Comercial": ["comercial", "carga"],
      "Servicio público": ["servicio publico", "publico", "taxi"], "Plataforma digital": ["plataforma", "uber", "didi", "app"],
    },
    excelAliases: ["uso", "tipo de uso", "uso del vehiculo"],
    formLabels: ["uso", "tipo de uso", "uso del vehiculo"],
  },
  {
    key: "numeroSerie", entity: "vehiculo", group: "Vehículo", label: "Número de serie (VIN)", type: "text",
    excelAliases: ["numero de serie", "num serie", "no serie", "serie", "vin", "niv", "no de serie"],
    formLabels: ["numero de serie", "serie", "vin", "niv", "no de serie"],
    requiredForPolicy: true,
  },
  {
    key: "numeroMotor", entity: "vehiculo", group: "Vehículo", label: "Número de motor", type: "text",
    excelAliases: ["numero de motor", "num motor", "no motor", "motor"],
    formLabels: ["numero de motor", "motor", "no de motor"],
  },
  {
    key: "placas", entity: "vehiculo", group: "Vehículo", label: "Placas", type: "text",
    excelAliases: ["placas", "placa", "matricula", "plates"],
    formLabels: ["placas", "placa", "matricula"],
  },
  {
    key: "color", entity: "vehiculo", group: "Vehículo", label: "Color", type: "text",
    excelAliases: ["color"],
    formLabels: ["color"],
  },
  // ---------- Póliza ----------
  {
    key: "paquete", entity: "vehiculo", group: "Póliza", label: "Paquete / Cobertura", type: "select",
    options: ["Amplia", "Limitada", "Responsabilidad Civil"],
    valueAliases: {
      "Amplia": ["amplia", "cobertura amplia", "amplia plus"],
      "Limitada": ["limitada", "cobertura limitada"],
      "Responsabilidad Civil": ["responsabilidad civil", "rc", "basica", "rc obligatoria"],
    },
    excelAliases: ["paquete", "cobertura", "plan", "tipo de cobertura", "tipo de seguro"],
    formLabels: ["paquete", "cobertura", "plan", "tipo de cobertura"],
  },
  {
    key: "formaPago", entity: "vehiculo", group: "Póliza", label: "Forma de pago", type: "select",
    options: ["Anual", "Semestral", "Trimestral", "Mensual"],
    valueAliases: {
      "Anual": ["anual", "contado"], "Semestral": ["semestral"], "Trimestral": ["trimestral"], "Mensual": ["mensual"],
    },
    excelAliases: ["forma de pago", "pago", "frecuencia de pago", "periodicidad"],
    formLabels: ["forma de pago", "frecuencia de pago", "periodicidad"],
  },
  {
    key: "inicioVigencia", entity: "vehiculo", group: "Póliza", label: "Inicio de vigencia", type: "date",
    excelAliases: ["inicio de vigencia", "inicio vigencia", "vigencia", "fecha de inicio", "desde"],
    formLabels: ["inicio de vigencia", "vigencia desde", "fecha de inicio", "inicio vigencia"],
  },
];

/** Columns that hold several fields at once. Only used on import, they get split. */
export const COMPOSITE_FIELDS = [
  {
    key: "_nombreCompleto", label: "Nombre completo (se separa)",
    excelAliases: ["nombre completo", "nombre del cliente", "cliente", "asegurado", "contratante", "nombre y apellidos", "nombre completo del cliente", "razon social", "full name"],
  },
  {
    key: "_apellidos", label: "Apellidos juntos (se separan)",
    excelAliases: ["apellidos", "apellido s", "apellidos paterno y materno"],
  },
  {
    key: "_vehiculo", label: "Vehículo completo (se separa)",
    excelAliases: ["vehiculo", "auto", "unidad", "carro", "coche", "descripcion vehiculo", "auto asegurado", "vehiculo asegurado"],
  },
  {
    key: "_direccion", label: "Dirección completa (se separa)",
    excelAliases: ["direccion", "domicilio", "direccion completa", "domicilio completo", "address"],
  },
] as const;

export type ImportTarget = FieldDef["key"] | (typeof COMPOSITE_FIELDS)[number]["key"];

export const FIELD_BY_KEY: Record<string, FieldDef> = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

export const CLIENT_FIELDS = FIELDS.filter((f) => f.entity === "cliente");
export const VEHICLE_FIELDS = FIELDS.filter((f) => f.entity === "vehiculo");

export function groupFields(list: FieldDef[]) {
  const groups: { name: string; fields: FieldDef[] }[] = [];
  for (const f of list) {
    let g = groups.find((x) => x.name === f.group);
    if (!g) groups.push((g = { name: f.group, fields: [] }));
    g.fields.push(f);
  }
  return groups;
}
