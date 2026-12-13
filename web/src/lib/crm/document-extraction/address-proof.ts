// Bills may show separate addresses for the supplier, the service and payment offices.
import { placeLine, streetLine } from './address-lines';
import { fold, lines, titleCase } from './text';
import { read, type PersonField, type ReadFields } from './types';

type Fields = ReadFields<PersonField>;

const CUSTOMER =
  /\b(?:DOMICILIO|DIRECCION)\s+(?:DE(?:L)?\s+)?(?:SUMINISTRO|SERVICIO|USUARIO|CLIENTE|CONSUMO|INSTALACION|ENTREGA|PREDIO|INMUEBLE|RECEPTOR)\b[: ]*/u;
const GENERIC = /^(?:DOMICILIO|DIRECCION)\b\s*[:.]?\s*/u;
const SUPPLIER = /EMISOR|DOMICILIO FISCAL|COMISION FEDERAL DE ELECTRICIDAD|TELEFONOS DE MEXICO/u;
const ACCOUNT_HEADING = /^ESTADO DE CUENTA\b/u;
const END =
  /^(?:EMISOR|DATOS (?:DE FACTURACION|DEL EMISOR)|DOMICILIO FISCAL|RFC\b|R\.F\.C\.|TOTAL|FECHA DE|PERIODO|(?:NO\.?|NUMERO) DE (?:CUENTA|SERVICIO)|LIMITE DE PAGO|TARIFA|DATOS DEL RECIBO)/u;
const STREET_PREFIX =
  /^(?:CALLE|C\.|AVENIDA|AV\.|BLVD\.|BOULEVARD|PRIVADA|CAMINO|CARRETERA|PASEO|CALZADA|ANDADOR)\s/u;
const POSTAL = /\b(?:C\.?\s?P\.?|CODIGO POSTAL)\s*[:.]?\s*(\d{5})\b/u;
const SERVICE_NUMBER = /^(?:NO\.?|NUMERO)\s+(?:DE\s+)?SERVICIO\b/u;

/** CFE prints the customer's address immediately before the service number. Anchor on that
 * block only if it contains a postcode, so we don't read the issuer's letterhead. */
function serviceBlock(all: readonly string[]): string[] {
  const at = all.findIndex((line) => SERVICE_NUMBER.test(line));
  if (at < 0) return [];
  const above = all.slice(Math.max(0, at - 5), at);
  const postal = above.findLastIndex((line) => POSTAL.test(line));
  if (postal < 1) return [];
  const colonyAndPostal = /^[^\d]+\bC\.?P\.?\s*\d{5}/u.test(above[postal] ?? '');
  const start = postal - (colonyAndPostal ? 1 : 2);
  const block = above.slice(Math.max(0, start));
  return block.some((line) => SUPPLIER.test(line)) ? [] : block;
}

function addressBlock(raw: string): { body: string[]; heading: boolean } {
  const all = lines(raw)
    .map(fold)
    .filter((line) => !ACCOUNT_HEADING.test(line));
  let at = all.findIndex((line) => CUSTOMER.test(line));
  if (at < 0) at = all.findIndex((line) => GENERIC.test(line) && !SUPPLIER.test(line));
  if (at < 0 && all.some((line) => SUPPLIER.test(line)))
    return { body: serviceBlock(all), heading: true };
  const block = all.slice(Math.max(0, at));
  if (at >= 0) block[0] = (block[0] ?? '').replace(CUSTOMER, '').replace(GENERIC, '').trim();
  const first =
    at >= 0
      ? 0
      : Math.max(
          0,
          block.findIndex((line) => STREET_PREFIX.test(line)),
        );
  const end = block.findIndex((line, i) => i > first && END.test(line));
  return {
    body: block.slice(first, end < 0 ? undefined : end).filter((line) => line !== ''),
    heading: at >= 0,
  };
}

const LABELS =
  /\b(CALLE|COLONIA|COL\.|C\.?\s?P\.?|CODIGO POSTAL|(?:NUMERO|NO\.?|NUM\.?)\s+(?:EXTERIOR|INTERIOR|EXT\.?|INT\.?)|MUNICIPIO|ALCALDIA|ESTADO)(?=[\s:.,]|$)\s*[:.]?\s*/gu;
function labelledField(label: string, value: string): Fields {
  if (label === 'CALLE') return streetLine(value);
  if (label.startsWith('COL')) return { colony: read(titleCase(value), true) };
  if (label.includes('EXT')) return { ext_number: read(value, true) };
  if (label.includes('INT')) return { int_number: read(value, true) };
  if (label === 'ESTADO') return { state: read(titleCase(value), true) };
  if (label === 'MUNICIPIO' || label === 'ALCALDIA')
    return { municipality: read(titleCase(value), true) };
  const code = /^\d{5}\b/u.exec(value)?.[0];
  return code === undefined ? {} : { postal_code: read(code, true) };
}

function labelled(body: readonly string[]): Fields {
  const text = body.join('\n');
  const matches = [...text.matchAll(LABELS)];
  let fields: Fields = {};
  for (const [i, m] of matches.entries()) {
    const value = text
      .slice(m.index + m[0].length, matches[i + 1]?.index)
      .split(/[\n,|;]/u)[0]
      ?.trim();
    if (value !== undefined && value !== '')
      fields = { ...labelledField(m[1] ?? '', value), ...fields };
  }
  return fields;
}

function postalLine(body: readonly string[]): Fields {
  const at = body.findIndex(
    (line) => POSTAL.test(line) || /^(?:COL\.?|COLONIA)\s+.+?\s+\d{5}$/u.test(line),
  );
  if (at < 0) return {};
  const line = body[at] ?? '';
  const next = body[at + 1] ?? '';
  const code = POSTAL.exec(line)?.[1] ?? /\b\d{5}$/u.exec(line)?.[0];
  const place = /^[A-ZÑ .-]+,\s*[A-ZÑ .-]+$/u.test(next) ? placeLine(next) : {};
  const colony = line
    .split(POSTAL)[0]
    ?.replace(/^(?:COL\.?|COLONIA)\s+/u, '')
    .replace(/[ ,.\d]+$/u, '')
    .trim();
  if (colony !== undefined && colony !== '' && !line.includes(':') && !STREET_PREFIX.test(line))
    place.colony = read(titleCase(colony), false);
  return code === undefined ? place : { ...place, postal_code: read(code, true) };
}

/** Unread fields stay empty for César. */
export function readAddressProof(text: string): Fields {
  const { body, heading } = addressBlock(text);
  const street = body.find((line) => STREET_PREFIX.test(line)) ?? (heading ? body[0] : undefined);
  const proposeStreet =
    street !== undefined &&
    !/^(?:C\.?P\.?|CODIGO POSTAL|MUNICIPIO|ESTADO|COL\.? |COLONIA)\b/u.test(street);
  const guessed = proposeStreet ? streetLine(street.split(',')[0] ?? street) : {};
  return { ...guessed, ...postalLine(body), ...labelled(body) };
}
