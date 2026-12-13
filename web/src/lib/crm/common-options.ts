// The most common answers of the free-text fields of a person, offered first while typing (the
// agent can still write anything). Selects keep their own fixed options, most common first.
import { COUNTRY_NAMES, NATIONALITY_NAMES, flagFor } from './countries';

const STATES = [
  'Ciudad de México',
  'Estado de México',
  'Jalisco',
  'Nuevo León',
  'Puebla',
  'Querétaro',
  'Guanajuato',
  'Morelos',
  'Hidalgo',
  'Veracruz',
  'Aguascalientes',
  'Baja California',
  'Baja California Sur',
  'Campeche',
  'Chiapas',
  'Chihuahua',
  'Coahuila',
  'Colima',
  'Durango',
  'Guerrero',
  'Michoacán',
  'Nayarit',
  'Oaxaca',
  'Quintana Roo',
  'San Luis Potosí',
  'Sinaloa',
  'Sonora',
  'Tabasco',
  'Tamaulipas',
  'Tlaxcala',
  'Yucatán',
  'Zacatecas',
] as const;

/** Names of the SAT's tax regimes for people, the ones agents meet most first. */
const FISCAL_REGIMES = [
  'Sueldos y salarios e ingresos asimilados a salarios',
  'Personas físicas con actividades empresariales y profesionales',
  'Régimen Simplificado de Confianza',
  'Arrendamiento',
  'Incorporación fiscal',
  'Sin obligaciones fiscales',
  'Personas morales con fines no lucrativos',
  'General de ley personas morales',
] as const;

const OCCUPATIONS = [
  'Empleado',
  'Comerciante',
  'Profesionista independiente',
  'Ama de casa',
  'Estudiante',
  'Jubilado',
  'Empresario',
  'Chofer',
] as const;

export const COMMON_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  nationality: NATIONALITY_NAMES,
  birth_country: COUNTRY_NAMES,
  country: COUNTRY_NAMES,
  state: STATES,
  fiscal_regime: FISCAL_REGIMES,
  occupation: OCCUPATIONS,
  pep_agency: ['Gobierno federal', 'Gobierno estatal', 'Gobierno municipal'],
};

/**
 * The common answers of a field, then what the agent already wrote elsewhere, without repeats.
 * Undefined when there is nothing to offer: the field is then a plain box, and becomes a
 * drop-down once it has options.
 */
export function withCommonOptions(
  field: string,
  seen: readonly string[] | undefined,
): readonly string[] | undefined {
  const common = COMMON_OPTIONS[field] ?? [];
  const taken = new Set(common.map((option) => option.toLowerCase()));
  const list = [...common, ...(seen ?? []).filter((option) => !taken.has(option.toLowerCase()))];
  return list.length === 0 ? undefined : list;
}

/** What a choice reads in the drop-down: countries and nationalities start with their flag. */
export function choiceLabel(field: string, choice: string): string {
  const kind =
    field === 'nationality'
      ? 'nationality'
      : field.endsWith('country') || field === 'country'
        ? 'country'
        : undefined;
  const flag = kind === undefined ? undefined : flagFor(kind, choice);
  return flag === undefined ? choice : `${flag}  ${choice}`;
}
