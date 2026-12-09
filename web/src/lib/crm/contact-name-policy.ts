import type { Database, Json } from '@/types/database';

export const NAME_REVIEW_MESSAGE =
  'El nombre completo se conserva; sus componentes necesitan revisión.';
export const NAME_COMPONENTS_MESSAGE = 'Edita los componentes del nombre en la ficha.';
export type NameEditCheck = 'allowed' | 'review' | 'components' | 'conflict' | 'unavailable';

type NameRow = Pick<
  Database['public']['Tables']['contacts']['Row'],
  'name' | 'person_type' | 'first_names' | 'last_name_1' | 'last_name_2'
>;

export function checkContactName(row: NameRow, field: string, value: Json): NameEditCheck {
  if (field === 'person_type' && value === 'moral') return 'allowed';
  if (row.person_type === 'moral' && field !== 'person_type') return 'allowed';
  const declaredName = [row.first_names, row.last_name_1, row.last_name_2]
    .map((part) => part?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
  if (declaredName !== row.name.trim()) return 'review';
  // The old deployed trigger would split a replacement full name into guessed components.
  if (field === 'name' && value !== row.name) return 'components';
  return 'allowed';
}
