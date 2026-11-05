// Generates example spreadsheets in ../samples to test the import detection.
// All people and data are fictional.
import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve(process.cwd(), "../samples");
fs.mkdirSync(OUT, { recursive: true });

async function ordenado() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Clientes");
  ws.addRow(["Nombre", "Apellido Paterno", "Apellido Materno", "Fecha de Nacimiento", "Sexo", "RFC", "Correo", "Celular",
    "CP", "Marca", "Submarca", "Modelo", "Versión", "No. de Serie", "Placas"]);
  ws.addRow(["Laura", "Méndez", "Ortiz", new Date(Date.UTC(1988, 4, 12)), "F", "MEOL880512AB1", "laura.mendez@example.com",
    "55 1234 5678", "03100", "Nissan", "Versa", 2021, "Advance CVT", "3N1CN8AE5ML812345", "NXR-123-A"]);
  ws.addRow(["Jorge Luis", "Ramírez", "Soto", new Date(Date.UTC(1979, 10, 3)), "M", "RASJ791103QW2", "jramirez@example.com",
    "+52 33 9876 5432", "44100", "VW", "Jetta", 2019, "Comfortline Tiptronic", "3VWCB6BU0KM123456", "JKL1234"]);
  ws.addRow(["Ana", "Torres", "", new Date(Date.UTC(1995, 0, 25)), "Femenino", "TOAN950125XY3", "ana.torres@example.com",
    "8112345678", "64000", "Toyota", "Corolla", 2023, "LE CVT", "JTDB4MEE5P3012345", "SXM456B"]);
  await wb.xlsx.writeFile(path.join(OUT, "1_clientes_ordenado.xlsx"));
}

async function desordenado() {
  const wb = new ExcelJS.Workbook();
  const notes = wb.addWorksheet("Notas");
  notes.addRow(["Recordar llamar el lunes"]);
  const ws = wb.addWorksheet("Cartera 2026");
  ws.addRow(["CARTERA DE CLIENTES AUTOS 2026"]);
  ws.addRow(["Agente: Promotoría Ejemplo"]);
  ws.addRow([]);
  ws.addRow(["#", "Cliente", "Auto", "Tel.", "e-mail", "R.F.C.", "Fec. Nac.", "C.P.", "Domicilio", "Cobertura", "Pago"]);
  ws.addRow([1, "María Fernanda Gómez de la Cruz", "Chevrolet Aveo LT 2018", "(55) 5555-0101", "MAFER.GOMEZ@EXAMPLE.COM",
    "GOCM900214HN4", "14/02/1990", 6600, "Av. Reforma 222 Int 5, Col. Juárez", "amplia", "mensual"]);
  ws.addRow([2, "Pedro Hernández López", "Honda CR-V Touring 2022", "4421112233", "pedro.hl@example.com",
    "HELP850730TT5", "30-07-1985", 76000, "Calle Hidalgo 15, Col. Centro", "Limitada", "Anual"]);
  ws.addRow([3, "María Fernanda Gómez de la Cruz", "Mazda 3 Sedán i Sport 2020", "(55) 5555-0101", "mafer.gomez@example.com",
    "GOCM900214HN4", "14/02/1990", 6600, "Av. Reforma 222 Int 5, Col. Juárez", "RC", "semestral"]);
  ws.addRow([]);
  ws.addRow(["", "Total", "3 autos"]);
  await wb.xlsx.writeFile(path.join(OUT, "2_cartera_desordenada.xlsx"));
}

function sinEncabezados() {
  // Semicolon separated, Windows-1252 encoded, no header row. Surnames first, like official lists.
  const lines = [
    "PEÑA NIETO ROSARIO;PENR821120AA1;rosario.pena@example.com;5512340000;09000;KIA;RIO;2024",
    "SÁNCHEZ ÁVILA CARLOS ALBERTO;SAAC760918BB2;carlos.sa@example.com;3311110000;45050;FORD;RANGER;2017",
  ];
  const text = lines.join("\r\n");
  const bytes = Buffer.from([...text].map((ch) => {
    const map: Record<string, number> = { "Ñ": 0xd1, "Á": 0xc1, "É": 0xc9, "Í": 0xcd, "Ó": 0xd3, "Ú": 0xda };
    return map[ch] ?? ch.charCodeAt(0);
  }));
  fs.writeFileSync(path.join(OUT, "3_sin_encabezados.csv"), bytes);
}

async function vertical() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Ficha");
  const rows: [string, string | number][] = [
    ["Nombre(s)", "Sofía"], ["Apellido paterno", "Castillo"], ["Apellido materno", "Ruiz"],
    ["CURP", "CARS920607MDFSZF09"], ["Correo electrónico", "sofia.castillo@example.com"], ["Teléfono", "5544332211"],
    ["Código postal", "11560"], ["Vehículo", "Kia Seltos EX 2022"], ["Número de serie", "KNDEU2A27N7123456"],
  ];
  for (const r of rows) ws.addRow(r);
  await wb.xlsx.writeFile(path.join(OUT, "4_ficha_vertical.xlsx"));
}

await ordenado();
await desordenado();
sinEncabezados();
await vertical();
console.log("samples written to", OUT);
