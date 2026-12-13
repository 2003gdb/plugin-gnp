import { describe, expect, it } from 'vitest';
import { policyReviewNotes } from './policy-review-notes';

const paymentDate = 'Fecha de pago: no se pudo leer, quedó como texto en "Más datos"';
const total = 'la prima no suma: partes $150.00 vs total $200.00';
const cancellation = 'tiene nota de cancelación u orden de trabajo';
const cancellationDate = 'FECHA DE CANC.: no se pudo leer, quedó como texto en "Más datos"';
const notes = [paymentDate, total, cancellation, cancellationDate];

describe('policyReviewNotes', () => {
  it('links other imported notes without adding a cancellation alert', () => {
    const review = policyReviewNotes(notes, false);
    expect(review.get('payment_date')).toEqual([paymentDate]);
    expect(review.get('total_premium')).toEqual([total]);
    expect(review.has('cancellation')).toBe(false);
    expect(policyReviewNotes([cancellation, cancellationDate], false).size).toBe(0);
  });

  it('keeps historical notes without a redundant cancellation warning', () => {
    expect([...policyReviewNotes(notes, true)]).toEqual([['import', [paymentDate, total]]]);
  });
});
