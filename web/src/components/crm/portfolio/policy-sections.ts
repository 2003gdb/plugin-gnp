// The groups of a policy's fields, shared by the details on the card and the new policy review, so
// a field added to a group appears in both.
import type { JSX } from 'react';
import { CalendarIcon, ListIcon, NoteIcon, PaymentIcon, PolicyIcon, XCircleIcon } from '../icons';

export const POLICY_DETAIL_SECTIONS = [
  {
    title: 'Vigencia',
    Icon: CalendarIcon,
    fields: ['start_on', 'end_on', 'issued_on'],
  },
  {
    title: 'Datos de la póliza',
    Icon: PolicyIcon,
    fields: ['insurer', 'line', 'policy_number', 'new_or_renewal', 'product', 'package'],
  },
  {
    title: 'Cobro',
    Icon: PaymentIcon,
    fields: ['payment_channel', 'payment_frequency', 'payment_status', 'payments_count'],
  },
  {
    title: 'Prima y comisión',
    Icon: ListIcon,
    fields: [
      'total_premium',
      'net_premium',
      'policy_fee',
      'installment_surcharge',
      'tax',
      'commission',
      'commission_paid',
    ],
  },
  {
    title: 'Datos complementarios',
    Icon: PolicyIcon,
    fields: [
      'previous_policy_number',
      'payment_date',
      'business_name',
      'indemnity_type',
      'special_authorization',
      'beneficiary_clause',
    ],
  },
  {
    title: 'Observaciones',
    Icon: NoteIcon,
    fields: ['observations'],
  },
  {
    title: 'Cancelación',
    Icon: XCircleIcon,
    fields: ['cancelled', 'cancel_cause'],
  },
] as const;

const CREATION_ORDER = ['Datos de la póliza', 'Vigencia', 'Cobro', 'Prima y comisión'] as const;

/** The groups the new policy review shows: the card's groups, limited to the fields it asks for. */
export function policyCreationSections(asked: readonly string[]): {
  title: string;
  Icon: () => JSX.Element;
  fields: string[];
}[] {
  return CREATION_ORDER.flatMap((title) => {
    const section = POLICY_DETAIL_SECTIONS.find((item) => item.title === title);
    const fields = (section?.fields ?? []).filter((field) => asked.includes(field));
    return section === undefined || fields.length === 0 ? [] : [{ title, Icon: section.Icon, fields }];
  });
}
