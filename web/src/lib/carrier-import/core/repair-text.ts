// Some insurer files already carry U+FFFD (�) where an accented letter or Ñ was, e.g. "MAR�A P�REZ".
// Each � stands for exactly one lost letter. A word is rebuilt only when exactly one known word fits;
// otherwise it stays as it came, so a guess never replaces a name.
import { ACCENTED_WORDS } from './accented-words.ts';

const LOST = '�';
const ACCENTED = new Set(['Á', 'É', 'Í', 'Ó', 'Ú', 'Ñ', 'Ü']);
const KNOWN = [...new Set(ACCENTED_WORDS)];

/** The known word that fits `upper` (with � only where the known word has an accented letter). */
function uniqueFit(upper: string): string | null {
  let found: string | null = null;
  for (const word of KNOWN) {
    if (word.length !== upper.length) continue;
    let fits = true;
    for (let i = 0; i < word.length && fits; i += 1) {
      const lost = upper[i] === LOST;
      fits = lost ? ACCENTED.has(word[i] ?? '') : upper[i] === word[i];
    }
    if (!fits) continue;
    if (found !== null && found !== word) return null;
    found = word;
  }
  return found;
}

function repairWord(word: string): string {
  if (!word.includes(LOST)) return word;
  const fit = uniqueFit(word.toLocaleUpperCase('es-MX'));
  if (fit === null) return word;
  // A mixed-case word ("P�rez") gets a lowercase letter except at its start; uppercase stays upper.
  const mixed = word !== word.toLocaleUpperCase('es-MX');
  let out = '';
  for (let i = 0; i < word.length; i += 1) {
    const char = word.charAt(i);
    const letter = fit.charAt(i);
    out += char !== LOST ? char : mixed && i > 0 ? letter.toLocaleLowerCase('es-MX') : letter;
  }
  return out;
}

/** Rebuilds the lost letters of `text` that can be told for sure; leaves the rest unchanged. */
export function repairLostLetters(text: string): string {
  if (!text.includes(LOST)) return text;
  return text.replace(/[^\s.,;:()/-]+/gu, repairWord);
}
