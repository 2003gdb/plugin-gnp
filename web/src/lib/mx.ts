// Helpers for Mexican data: names, RFC, CURP, phones, postal codes, states, car brands.
import { ESTADOS_MX } from "./fields";

/** lowercase, no accents, only letters/digits separated by single spaces. */
export function norm(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

export function clean(s: unknown): string {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

export const RE_RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
export const RE_CURP = /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/;
export const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const RE_VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
export const RE_PLACAS = /^[A-Z0-9]{1,4}[- ]?[A-Z0-9]{2,4}[- ]?[A-Z0-9]{0,3}$/;

export function upperId(s: unknown): string {
  return String(s ?? "").toUpperCase().replace(/[\s.\-]/g, "");
}

// ---------------------------------------------------------------------------
// Car brands sold in Mexico. Aliases map to the canonical name.
export const BRANDS: Record<string, string[]> = {
  "Acura": ["acura"], "Alfa Romeo": ["alfa romeo", "alfa"], "Audi": ["audi"], "BAIC": ["baic"],
  "BMW": ["bmw"], "BYD": ["byd"], "Buick": ["buick"], "Cadillac": ["cadillac"], "Changan": ["changan"],
  "Chevrolet": ["chevrolet", "gm", "general motors"], "Chirey": ["chirey"], "Chrysler": ["chrysler"],
  "Cupra": ["cupra"], "Dodge": ["dodge"], "Fiat": ["fiat"], "Ford": ["ford"], "GAC": ["gac"],
  "GMC": ["gmc"], "Geely": ["geely"], "Great Wall": ["great wall", "gwm"], "Honda": ["honda"],
  "Hyundai": ["hyundai"], "Infiniti": ["infiniti"], "JAC": ["jac"], "Jaguar": ["jaguar"],
  "Jeep": ["jeep"], "Jetour": ["jetour"], "KIA": ["kia"], "Land Rover": ["land rover"],
  "Lexus": ["lexus"], "Lincoln": ["lincoln"], "MG": ["mg"], "Mazda": ["mazda"],
  "Mercedes-Benz": ["mercedes benz", "mercedes", "mb"], "Mini": ["mini"], "Mitsubishi": ["mitsubishi"],
  "Nissan": ["nissan"], "Omoda": ["omoda"], "Peugeot": ["peugeot"], "Porsche": ["porsche"],
  "RAM": ["ram"], "Renault": ["renault"], "SEAT": ["seat"], "Subaru": ["subaru"], "Suzuki": ["suzuki"],
  "Tesla": ["tesla"], "Toyota": ["toyota"], "Volkswagen": ["volkswagen", "vw", "volks wagen"],
  "Volvo": ["volvo"],
};

/** Finds a brand at the start of (or inside) a text. Returns canonical name and the alias found. */
export function findBrand(text: string): { brand: string; alias: string; index: number } | null {
  const n = ` ${norm(text)} `;
  let best: { brand: string; alias: string; index: number } | null = null;
  for (const [brand, aliases] of Object.entries(BRANDS)) {
    for (const a of aliases) {
      const i = n.indexOf(` ${a} `);
      if (i >= 0 && (!best || i < best.index || (i === best.index && a.length > best.alias.length))) {
        best = { brand, alias: a, index: i };
      }
    }
  }
  return best;
}

export function canonicalBrand(text: string): string | null {
  const b = findBrand(text);
  return b && b.index === 0 ? b.brand : null;
}

// ---------------------------------------------------------------------------
const ESTADO_ALIASES: Record<string, string[]> = {
  "Ciudad de México": ["cdmx", "ciudad de mexico", "distrito federal", "df", "d f", "mexico df", "cd de mexico", "cd mx"],
  "Estado de México": ["estado de mexico", "edomex", "edo mex", "edo de mexico", "mex", "mexico"],
  "Baja California": ["bc", "baja california norte"], "Baja California Sur": ["bcs"],
  "Coahuila": ["coahuila de zaragoza", "coah"], "Michoacán": ["michoacan de ocampo", "mich"],
  "Veracruz": ["veracruz de ignacio de la llave", "ver"], "Nuevo León": ["nl", "n l"],
  "Querétaro": ["queretaro de arteaga", "qro"], "Quintana Roo": ["q roo", "qroo"],
  "San Luis Potosí": ["slp"], "Jalisco": ["jal"], "Guanajuato": ["gto"], "Aguascalientes": ["ags"],
  "Chihuahua": ["chih"], "Tamaulipas": ["tamps"], "Sinaloa": ["sin"], "Sonora": ["son"], "Puebla": ["pue"],
  "Yucatán": ["yuc"], "Oaxaca": ["oax"], "Guerrero": ["gro"], "Hidalgo": ["hgo"], "Morelos": ["mor"],
  "Tabasco": ["tab"], "Chiapas": ["chis"], "Durango": ["dgo"], "Zacatecas": ["zac"], "Nayarit": ["nay"],
  "Tlaxcala": ["tlax"], "Campeche": ["camp"], "Colima": ["col"],
};

export function canonicalEstado(text: string): string | null {
  const n = norm(text);
  if (!n) return null;
  for (const e of ESTADOS_MX) if (norm(e) === n) return e;
  for (const [e, aliases] of Object.entries(ESTADO_ALIASES)) if (aliases.includes(n)) return e;
  return null;
}

// ---------------------------------------------------------------------------
export function normalizePhone(s: unknown): string {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
  if (d.length === 13 && d.startsWith("521")) d = d.slice(3);
  if (d.length === 13 && (d.startsWith("044") || d.startsWith("045"))) d = d.slice(3);
  return d;
}

export function normalizeCP(s: unknown): string {
  const d = String(s ?? "").replace(/\D/g, "");
  if (d.length === 4) return "0" + d; // Excel drops the leading zero of CDMX codes like 06600
  return d;
}

// ---------------------------------------------------------------------------
// Dates. Output is always ISO yyyy-mm-dd.
const MONTHS: Record<string, number> = {
  ene: 1, enero: 1, jan: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, apr: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, aug: 8,
  sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11,
  dic: 12, diciembre: 12, dec: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += y > (new Date().getFullYear() % 100) + 1 ? 1900 : 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseDate(input: unknown): string | null {
  const s = clean(input);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    // Mexico writes day first. Only flip when the first number cannot be a day-month combo.
    const a = +m[1], b = +m[2];
    if (b > 12 && a <= 12) return iso(+m[3], a, b);
    return iso(+m[3], b, a);
  }
  m = norm(s).match(/^(\d{1,2}) (?:de )?([a-z]+) (?:de |del )?(\d{2,4})$/);
  if (m && MONTHS[m[2]]) return iso(+m[3], MONTHS[m[2]], +m[1]);
  // Excel serial number (days since 1899-12-30)
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Math.floor(+s);
    if (n > 7000 && n < 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
      return dt.toISOString().slice(0, 10);
    }
  }
  return null;
}

export function formatDMY(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : isoDate;
}

// ---------------------------------------------------------------------------
// CURP and RFC carry the birth date and (CURP) the sex. Used to fill blanks.
export function infoFromCURP(curp: string): { fechaNacimiento?: string; sexo?: string } {
  const c = upperId(curp);
  if (!RE_CURP.test(c)) return {};
  const yy = +c.slice(4, 6), mm = +c.slice(6, 8), dd = +c.slice(8, 10);
  const century = /\d/.test(c[16]) ? 1900 : 2000;
  const fecha = iso(century + yy, mm, dd) ?? undefined;
  const sexo = c[10] === "H" ? "Masculino" : c[10] === "M" ? "Femenino" : undefined;
  return { fechaNacimiento: fecha, sexo };
}

export function infoFromRFC(rfc: string): { fechaNacimiento?: string } {
  const r = upperId(rfc);
  if (r.length !== 13 || !RE_RFC.test(r)) return {};
  const yy = +r.slice(4, 6), mm = +r.slice(6, 8), dd = +r.slice(8, 10);
  const nowYY = new Date().getFullYear() % 100;
  const fecha = iso((yy > nowYY ? 1900 : 2000) + yy, mm, dd);
  return fecha ? { fechaNacimiento: fecha } : {};
}

// ---------------------------------------------------------------------------
// Splitting a full name. Mexican names are usually "Nombre(s) Paterno Materno",
// but official lists often use "Paterno Materno Nombre(s)". When a CURP or RFC
// is available, its first letters tell us which order the name is in.
const PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "san", "santa", "mc", "van", "von", "da", "di"]);

function groupTokens(full: string): string[] {
  const raw = clean(full).replace(/,/g, " ").split(" ").filter(Boolean);
  const out: string[] = [];
  let buf: string[] = [];
  for (const t of raw) {
    buf.push(t);
    if (!PARTICLES.has(norm(t))) {
      out.push(buf.join(" "));
      buf = [];
    }
  }
  if (buf.length) out.push(buf.join(" "));
  return out;
}

function firstLetter(s: string) {
  const n = norm(s).replace(/^(de |del |la |las |los |y |mc )+/, "");
  return n.charAt(0).toUpperCase();
}

function firstGivenName(nombres: string) {
  // CURP skips MARIA and JOSE when there is a second given name.
  const parts = clean(nombres).split(" ");
  if (parts.length > 1 && ["maria", "ma", "jose", "j"].includes(norm(parts[0]))) return parts[1];
  return parts[0] ?? "";
}

export function splitFullName(full: string, curpOrRfc?: string) {
  const hadComma = full.includes(",");
  const t = groupTokens(full);
  if (t.length === 0) return { nombre: "", apellidoPaterno: "", apellidoMaterno: "" };
  if (t.length === 1) return { nombre: t[0], apellidoPaterno: "", apellidoMaterno: "" };
  if (hadComma) {
    // "Paterno Materno, Nombre(s)"
    const [ap, nm] = full.split(",");
    const a = groupTokens(ap);
    return { nombre: clean(nm), apellidoPaterno: a[0] ?? "", apellidoMaterno: a.slice(1).join(" ") };
  }
  const givenFirst = t.length === 2
    ? { nombre: t[0], apellidoPaterno: t[1], apellidoMaterno: "" }
    : { nombre: t.slice(0, -2).join(" "), apellidoPaterno: t[t.length - 2], apellidoMaterno: t[t.length - 1] };
  const surnamesFirst = t.length === 2
    ? { nombre: t[1], apellidoPaterno: t[0], apellidoMaterno: "" }
    : { nombre: t.slice(2).join(" "), apellidoPaterno: t[0], apellidoMaterno: t[1] };

  const id = upperId(curpOrRfc ?? "");
  if (id.length >= 4) {
    const fits = (p: typeof givenFirst) =>
      firstLetter(p.apellidoPaterno) === id[0] &&
      (!p.apellidoMaterno || firstLetter(p.apellidoMaterno) === id[2]) &&
      firstLetter(firstGivenName(p.nombre)) === id[3];
    if (fits(surnamesFirst) && !fits(givenFirst)) return surnamesFirst;
  }
  return givenFirst;
}

export function fullName(c: { nombre?: string; apellidoPaterno?: string; apellidoMaterno?: string }) {
  return clean([c.nombre, c.apellidoPaterno, c.apellidoMaterno].filter(Boolean).join(" "));
}

/** "NISSAN VERSA ADVANCE 2020" -> marca, modelo, version, anio */
export function splitVehicle(text: string) {
  let rest = clean(text);
  const out: { marca?: string; modelo?: string; version?: string; anio?: string } = {};
  const year = rest.match(/\b(19[89]\d|20[0-4]\d)\b/);
  if (year) {
    out.anio = year[1];
    rest = clean(rest.replace(year[0], " ").replace(/\bmodelo\b/i, " "));
  }
  const b = findBrand(rest);
  if (b) {
    out.marca = b.brand;
    const words = rest.split(" ");
    const aliasWords = b.alias.split(" ").length;
    // Position of the brand in the original word list
    let idx = 0;
    for (let i = 0; i < words.length; i++) {
      if (norm(words.slice(i, i + aliasWords).join(" ")) === b.alias) { idx = i; break; }
    }
    const after = words.slice(idx + aliasWords);
    if (after.length) out.modelo = after[0];
    if (after.length > 1) out.version = after.slice(1).join(" ");
  } else if (rest) {
    const words = rest.split(" ");
    out.modelo = words[0];
    if (words.length > 1) out.version = words.slice(1).join(" ");
  }
  return out;
}

/** Best effort: pulls CP and colonia out of a one-line address. */
export function splitAddress(text: string) {
  let s = clean(text);
  const out: { calle?: string; numeroExterior?: string; numeroInterior?: string; colonia?: string; codigoPostal?: string } = {};
  const cp = s.match(/(?:c\.?\s?p\.?\s*)?\b(\d{5})\b/i);
  if (cp) {
    out.codigoPostal = cp[1];
    s = clean(s.replace(cp[0], " "));
  }
  const col = s.match(/\bcol(?:onia)?\.?\s+([^,]+)/i);
  if (col) {
    out.colonia = clean(col[1]);
    s = clean(s.replace(col[0], " "));
  }
  const int = s.match(/\b(?:int(?:erior)?|depto|dpto)\.?\s*#?\s*([a-z0-9\-]+)/i);
  if (int) {
    out.numeroInterior = int[1];
    s = clean(s.replace(int[0], " "));
  }
  const first = s.split(",")[0];
  const num = first.match(/^(.*?)(?:\s+(?:no\.?|num\.?|#)\s*|\s+)(\d+[a-z]?)\b(.*)$/i);
  if (num && num[1]) {
    out.calle = clean(num[1]);
    out.numeroExterior = num[2];
  } else {
    out.calle = clean(first);
  }
  return out;
}
