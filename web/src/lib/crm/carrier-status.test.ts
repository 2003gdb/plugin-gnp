import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  buildCarrierPolicySnapshot,
  calendarDaysBetween,
  classifyClient,
  classifyPolicy,
  compareClientUrgency,
  deduplicateLatestReceipts,
  isPortfolioState,
  mexicoToday,
  RENEWAL_WINDOW_DAYS,
  URGENT_RENEWAL_DAYS,
  type PolicyStatusInput,
  type ReceiptObservationSummary,
  type RenewalObservationSummary,
} from './carrier-status';

const TODAY = '2026-12-08';

function policy(overrides: Partial<PolicyStatusInput> = {}): PolicyStatusInput {
  return {
    id: 'pol-1',
    insurer: 'GNP',
    policy_number: '00001000000001',
    renewal_policy_number: null,
    previous_policy_number: null,
    cancelled: false,
    end_on: '2027-06-01',
    cancel_ot: null,
    cancel_date: null,
    ...overrides,
  };
}

function receipt(overrides: Partial<ReceiptObservationSummary> = {}): ReceiptObservationSummary {
  return {
    carrier: 'gnp',
    policy_number: '00001000000001',
    external_folio: '100000000001',
    report_kind: 'pending_receipts',
    channel: 'bank_debit',
    carrier_status: 'pendiente',
    period_start: '2026-12-10',
    period_end: '2027-01-10',
    is_additional_contribution: false,
    observed_at: '2026-12-08T12:00:00Z',
    ...overrides,
  };
}

function renewal(overrides: Partial<RenewalObservationSummary> = {}): RenewalObservationSummary {
  return {
    carrier: 'gnp',
    policy_number: '00001000000001',
    renewal_status: 'por_renovar',
    end_on: '2026-12-20',
    renewed_policy_number: null,
    observed_at: '2026-12-08T12:00:00Z',
    ...overrides,
  };
}

describe('calendar helpers & constants', () => {
  it('uses unified 45-day renewal window and 7-day urgent threshold', () => {
    expect(RENEWAL_WINDOW_DAYS).toBe(45);
    expect(URGENT_RENEWAL_DAYS).toBe(7);
  });

  it('computes America/Mexico_City date even across UTC midnight boundary', () => {
    // 2026-12-09T03:00:00Z is still 2026-12-08 21:00 in America/Mexico_City (UTC-6).
    expect(mexicoToday(new Date('2026-12-09T03:00:00Z'))).toBe('2026-12-08');
    expect(addCalendarDays('2026-12-08', 45)).toBe('2027-01-22');
    expect(calendarDaysBetween('2026-12-08', '2027-01-22')).toBe(45);
  });

  it('validates portfolio state literals', () => {
    expect(isPortfolioState('por_renovar')).toBe(true);
    expect(isPortfolioState('cancelada')).toBe(true);
    expect(isPortfolioState('bien')).toBe(true);
    expect(isPortfolioState('sin_datos')).toBe(true);
    expect(isPortfolioState('antiguo_cliente')).toBe(false);
    expect(isPortfolioState(undefined)).toBe(false);
  });
});

describe('honest 4-state policy classification', () => {
  it('classifies policies without end_on and without carrier observations as sin_datos', () => {
    const result = classifyPolicy({
      policy: policy({ end_on: null }),
      receipts: [],
      renewal: undefined,
      today: TODAY,
    });
    expect(result).toEqual({
      state: 'sin_datos',
      urgencyRank: 200,
      daysUntil: null,
      reason: null,
    });
  });

  it('treats silent bank_debit + pendiente receipts as bien without alarming', () => {
    const result = classifyPolicy({
      policy: policy({ end_on: null }),
      receipts: [receipt({ channel: 'bank_debit', carrier_status: 'pendiente' })],
      renewal: undefined,
      today: TODAY,
    });
    expect(result.state).toBe('bien');
    expect(result.reason).toBeNull();
  });

  it('flags bank_debit + rechazado as highest-urgency por_renovar', () => {
    const result = classifyPolicy({
      policy: policy({ end_on: '2027-06-01' }),
      receipts: [
        receipt({
          channel: 'bank_debit',
          carrier_status: 'rechazado',
          period_start: '2026-12-05',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(result).toMatchObject({
      state: 'por_renovar',
      urgencyRank: 14,
      daysUntil: -3,
      reason: 'Cobro Rechazado · cancela en 27d',
    });
    expect(result.reasonDetail).toContain('sigue vigente');
  });

  it('separates overdue receipts inside grace from those past grace (GNP 30d and Quálitas grace_end)', () => {
    const inGrace = classifyPolicy({
      policy: policy({ end_on: '2027-06-01' }),
      receipts: [
        receipt({
          channel: 'agent_collection',
          carrier_status: 'pendiente_exigible',
          period_start: '2026-11-28',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(inGrace.state).toBe('por_renovar');
    expect(inGrace.urgencyRank).toBe(16);
    expect(inGrace.reason).toBe('Vencido · cancela en 20d');
    expect(inGrace.reasonDetail).toContain('sigue vigente');

    const pastGrace = classifyPolicy({
      policy: policy({ end_on: '2027-06-01' }),
      receipts: [
        receipt({
          channel: 'agent_collection',
          carrier_status: 'pendiente_exigible',
          period_start: '2026-11-01',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(pastGrace.state).toBe('por_renovar');
    expect(pastGrace.urgencyRank).toBe(10);
    expect(pastGrace.reason).toBe('Sin cobertura · 37d');
    expect(pastGrace.reasonDetail).toContain('sin cobertura');

    const qualitasZeroGrace = classifyPolicy({
      policy: policy({ insurer: 'Quálitas', end_on: '2027-06-01' }),
      receipts: [
        receipt({
          carrier: 'qualitas',
          channel: 'unknown',
          carrier_status: 'pendiente_exigible',
          period_start: '2026-12-06',
          grace_end: '2026-12-06',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(qualitasZeroGrace.reason).toBe('Sin cobertura · 2d');
    expect(qualitasZeroGrace.reasonDetail).toContain('no tiene plazo adicional');
  });

  it('never marks a policy cancelada while it still has an active pending receipt', () => {
    const result = classifyPolicy({
      policy: policy({ cancelled: false, end_on: '2027-06-01' }),
      receipts: [
        receipt({
          external_folio: '100000000001',
          report_kind: 'cancelled_receipts',
          carrier_status: 'cancelado',
        }),
        receipt({
          external_folio: '100000000002',
          report_kind: 'pending_receipts',
          channel: 'bank_debit',
          carrier_status: 'pendiente',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(result.state).toBe('bien');
  });

  it('marks a policy cancelada when cancelled_receipts exist with no active pending receipts', () => {
    const result = classifyPolicy({
      policy: policy({ cancelled: false, end_on: '2027-06-01' }),
      receipts: [
        receipt({
          external_folio: '100000000001',
          report_kind: 'cancelled_receipts',
          carrier_status: 'cancelado',
        }),
      ],
      renewal: undefined,
      today: TODAY,
    });
    expect(result.state).toBe('cancelada');
    expect(result.reason).toBe('Cancelada');
  });

  it('classifies renewals <= 7d as urgent por_renovar, 8..45d as por_renovar, and 46d+ as bien', () => {
    const at7 = classifyPolicy({
      policy: policy({ end_on: addCalendarDays(TODAY, 7) }),
      receipts: [],
      renewal: undefined,
      today: TODAY,
    });
    expect(at7).toEqual({
      state: 'por_renovar',
      urgencyRank: 20,
      daysUntil: 7,
      reason: 'Renueva en 7d',
    });

    const at45 = classifyPolicy({
      policy: policy({ end_on: addCalendarDays(TODAY, 45) }),
      receipts: [],
      renewal: undefined,
      today: TODAY,
    });
    expect(at45).toEqual({
      state: 'por_renovar',
      urgencyRank: 40,
      daysUntil: 45,
      reason: 'Renueva en 45d',
    });

    const at46 = classifyPolicy({
      policy: policy({ end_on: addCalendarDays(TODAY, 46) }),
      receipts: [],
      renewal: undefined,
      today: TODAY,
    });
    expect(at46.state).toBe('bien');
  });

  it('marks already-renovada policies as bien even when end_on is within 45 days', () => {
    const result = classifyPolicy({
      policy: policy({ end_on: addCalendarDays(TODAY, 3) }),
      receipts: [],
      renewal: renewal({ renewal_status: 'renovada', renewed_policy_number: '00002000000001' }),
      today: TODAY,
    });
    expect(result.state).toBe('bien');
  });

  it('keeps a confirmed payment when a pending export reintroduces the same receipt', () => {
    const paid = receipt({
      report_kind: 'paid_receipts',
      paid_on: '2026-12-07',
      observed_at: '2026-12-08T10:00:00Z',
    });
    const pending = receipt({
      report_kind: 'pending_receipts',
      observed_at: '2026-12-09T10:00:00Z',
    });
    expect([...deduplicateLatestReceipts([paid, pending]).values()]).toEqual([paid]);
  });

  it('deduplicates append-only receipts by latest observed_at per folio', () => {
    const latest = deduplicateLatestReceipts([
      receipt({
        external_folio: '100000000001',
        report_kind: 'pending_receipts',
        carrier_status: 'rechazado',
        observed_at: '2026-12-01T10:00:00Z',
      }),
      receipt({
        external_folio: '100000000001',
        report_kind: 'paid_receipts',
        carrier_status: 'pagado',
        observed_at: '2026-12-05T10:00:00Z',
      }),
    ]);
    expect(latest.get('gnp|100000000001')?.report_kind).toBe('paid_receipts');
  });
});

describe('multi-policy client precedence & global urgency sorting', () => {
  it('enforces por_renovar > cancelada > bien > sin_datos across multiple policies', () => {
    expect(classifyClient({ policies: [], today: TODAY }).state).toBe('sin_datos');

    const bienAndSinDatos = classifyClient({
      policies: [policy({ end_on: null }), policy({ id: 'p2', end_on: '2027-08-01' })],
      today: TODAY,
    });
    expect(bienAndSinDatos.state).toBe('bien');

    const canceladaBeatsBien = classifyClient({
      policies: [
        policy({ id: 'p1', end_on: '2027-08-01' }),
        policy({ id: 'p2', cancelled: true, end_on: '2027-08-01' }),
      ],
      today: TODAY,
    });
    expect(canceladaBeatsBien.state).toBe('cancelada');

    const snapshot = buildCarrierPolicySnapshot(
      [
        receipt({
          policy_number: '00001000000009',
          channel: 'bank_debit',
          carrier_status: 'rechazado',
        }),
      ],
      [],
    );
    const porRenovarBeatsCancelada = classifyClient({
      policies: [
        policy({ id: 'p1', policy_number: '00001000000001', cancelled: true }),
        policy({ id: 'p2', policy_number: '00001000000009', end_on: '2027-08-01' }),
      ],
      snapshot,
      today: TODAY,
    });
    expect(porRenovarBeatsCancelada.state).toBe('por_renovar');
    expect(porRenovarBeatsCancelada.urgencyReason).toBe('Cobro Rechazado');
  });

  it('sorts global urgency with rejections and soonest renewals first', () => {
    const rows = [
      { urgencyRank: 40, urgencyDays: 30, name: 'Cliente C' },
      { urgencyRank: 20, urgencyDays: 2, name: 'Cliente B' },
      { urgencyRank: 10, urgencyDays: -1, name: 'Cliente A' },
      { urgencyRank: 20, urgencyDays: 5, name: 'Cliente D' },
    ];
    rows.sort(compareClientUrgency);
    expect(rows.map((r) => r.name)).toEqual(['Cliente A', 'Cliente B', 'Cliente D', 'Cliente C']);
  });
});
