// Which side of an INE the OCR text shows, so the new client flow can accept only the front and the
// back. Empty means the photo is not an INE. Nothing here reads values: that is `ine.ts`.
import { findCurp } from './curp';
import { readMrz } from './mrz';
import { fold, lines } from './text';

export type IneSide = 'frente' | 'vuelta';

/** The first line of the machine-readable zone: it starts with the document type and country. */
const MRZ_FIRST_LINE = /IDMEX\d/u;

function isFront(text: string): boolean {
  if (fold(text).includes('CREDENCIAL PARA VOTAR') || findCurp(text) !== undefined) return true;
  const labels = lines(text).map(fold);
  return labels.some((l) => /^NOMBRE\b/u.test(l)) && labels.some((l) => /^DOMICILIO\b/u.test(l));
}

function isBack(text: string, today: Date): boolean {
  if (MRZ_FIRST_LINE.test(fold(text).replace(/\s/gu, ''))) return true;
  const mrz = readMrz(text, today);
  return mrz.birthDate !== undefined || mrz.name.last_name_1 !== undefined;
}

export function ineSides(text: string, today: Date): IneSide[] {
  const sides: IneSide[] = [];
  if (isFront(text)) sides.push('frente');
  if (isBack(text, today)) sides.push('vuelta');
  return sides;
}

const SIDE_NAME: Readonly<Record<IneSide, string>> = { frente: 'el frente', vuelta: 'la vuelta' };

/** Why a photo cannot join the INE sides already taken, or undefined when it fits. */
export function ineRejection(sides: readonly IneSide[], taken: readonly IneSide[]): string | undefined {
  if (sides.length === 0) return 'No parece una INE. Toma la foto de nuevo.';
  const repeated = sides.filter((side) => taken.includes(side));
  if (repeated.length === 0) return undefined;
  return `Ya tienes ${repeated.map((side) => SIDE_NAME[side]).join(' y ')}.`;
}
