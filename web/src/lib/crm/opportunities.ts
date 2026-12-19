// Sales opportunities (owner, 2026-12-19): the "Oportunidades" filters find clients and families who
// lack an insurance they need. Several can be picked at once (a client must have all of them); the
// clients who need it most come first, without saying why on screen. Pure: the data comes from
// opportunities-data.ts.

export const OPPORTUNITIES = [
  { value: 'sin_gmm', label: 'Sin Gastos médicos' },
  { value: 'sin_vida', label: 'Sin Vida' },
  { value: 'pareja', label: 'Pareja sin seguro' },
  { value: 'hijos', label: 'Hijos sin seguro' },
  { value: 'auto', label: 'Auto sin seguro' },
  { value: 'recuperar', label: 'Por recuperar' },
] as const;

export type Opportunity = (typeof OPPORTUNITIES)[number]['value'];

export const isOpportunity = (value: string): value is Opportunity =>
  OPPORTUNITIES.some((o) => o.value === value);

export interface OpportunityPolicy {
  readonly line: string | null;
  readonly vehicle_id: string | null;
  readonly cancelled: boolean;
  readonly cancel_date: string | null;
  readonly end_on: string | null;
  readonly renewal_policy_number: string | null;
  /** The carrier reported it cancelled (the agent may not have confirmed it yet). */
  readonly carrierCancelled: boolean;
}

export interface OpportunityPerson {
  readonly age: number | null;
  readonly marital_status: string | null;
  readonly medical_service: string | null;
  readonly income_range: string | null;
  /** Policies where the person is contratante. */
  readonly contracted: readonly OpportunityPolicy[];
  /** Policies where the person appears in any role (contratante, asegurado, conductor). */
  readonly covered: readonly OpportunityPolicy[];
  /** The person's cars, each with the policies linked to it. */
  readonly vehicles: readonly { readonly policies: readonly OpportunityPolicy[] }[];
}

export interface OpportunityRelative {
  readonly relationship: string | null;
  readonly economic_dependent: boolean | null;
  readonly covered: readonly OpportunityPolicy[];
}

export interface ClientOpportunities {
  readonly matches: ReadonlySet<Opportunity>;
  /** How much each matched opportunity is needed: more signals, more need. */
  readonly need: Readonly<Partial<Record<Opportunity, number>>>;
}

/** In force today: not cancelled (by the agent or the carrier) and not expired. No end date counts. */
export function isActivePolicy(p: OpportunityPolicy, today: string): boolean {
  if (p.cancelled || p.cancel_date !== null || p.carrierCancelled) return false;
  return p.end_on === null || p.end_on >= today;
}

/** Cancelled or expired, and not renewed. */
function isLapsed(p: OpportunityPolicy, today: string): boolean {
  return !isActivePolicy(p, today) && p.renewal_policy_number === null;
}

const lineOf = (p: OpportunityPolicy): string | null =>
  p.line ?? (p.vehicle_id === null ? null : 'autos');

const hasActive = (policies: readonly OpportunityPolicy[], today: string, line?: string): boolean =>
  policies.some((p) => isActivePolicy(p, today) && (line === undefined || lineOf(p) === line));

const count = (flags: readonly boolean[]): number => flags.filter(Boolean).length;

/** A line the person had (as contratante) and no longer has in force. */
function hasLapsedLine(person: OpportunityPerson, today: string): boolean {
  return person.contracted.some((p) => {
    const line = lineOf(p);
    return isLapsed(p, today) && line !== null && !hasActive(person.contracted, today, line);
  });
}

export function clientOpportunities(
  person: OpportunityPerson,
  relatives: readonly OpportunityRelative[],
  today: string,
): ClientOpportunities {
  const uninsured = (r: OpportunityRelative): boolean => !hasActive(r.covered, today);
  const partners = relatives.filter((r) => r.relationship === 'pareja');
  const children = relatives.filter((r) => r.relationship === 'hijo');
  const dependents = relatives.some((r) => r.economic_dependent === true);
  const couple =
    person.marital_status === 'casado' ||
    person.marital_status === 'union_libre' ||
    partners.length > 0;

  const found: [Opportunity, boolean, number][] = [
    [
      'sin_gmm',
      !hasActive(person.covered, today, 'gastos_medicos'),
      count([
        (person.age ?? 0) >= 50,
        person.medical_service === 'imss' || person.medical_service === 'issste',
        person.income_range === 'mas_40',
        dependents,
      ]),
    ],
    [
      'sin_vida',
      !hasActive(person.covered, today, 'vida'),
      count([couple, children.length > 0, dependents]),
    ],
    ['pareja', partners.some(uninsured), 0],
    ['hijos', children.some(uninsured), 0],
    ['auto', person.vehicles.some((v) => !hasActive(v.policies, today)), 0],
    ['recuperar', hasLapsedLine(person, today), 0],
  ];
  const matched = found.filter(([, match]) => match);
  return {
    matches: new Set(matched.map(([o]) => o)),
    need: Object.fromEntries(matched.map(([o, , need]) => [o, need])),
  };
}

export interface IndexedClient extends ClientOpportunities {
  readonly id: string;
}

/**
 * The clients with every picked opportunity, the neediest first. `index` comes in the list's normal
 * order, which breaks ties.
 */
export function rankOpportunities(
  index: readonly IndexedClient[],
  picked: readonly Opportunity[],
): string[] {
  const needOf = (c: IndexedClient): number => picked.reduce((sum, o) => sum + (c.need[o] ?? 0), 0);
  return index
    .filter((c) => picked.every((o) => c.matches.has(o)))
    .map((c, at) => ({ id: c.id, need: needOf(c), at }))
    .sort((a, b) => (b.need !== a.need ? b.need - a.need : a.at - b.at))
    .map((c) => c.id);
}

/** The opportunities at least one client has; the menu hides the rest. */
export function availableOpportunities(index: readonly IndexedClient[]): Opportunity[] {
  return OPPORTUNITIES.map((o) => o.value).filter((o) => index.some((c) => c.matches.has(o)));
}
