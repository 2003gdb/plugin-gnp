/** The additive CRM index and the deployed Carlos index share the same read contract. */
export type ContactSearchColumn = 'crm_search_text' | 'search_text';

interface SearchResult {
  readonly status: number;
  readonly error: { readonly code: string; readonly message: string } | null;
}

const MISSING_COLUMN_MESSAGES = new Set([
  'column contacts.crm_search_text does not exist',
  'column contacts."crm_search_text" does not exist',
  'column crm_search_text does not exist',
  'column "crm_search_text" does not exist',
]);

function missingCrmSearchColumn(error: SearchResult['error']): boolean {
  if (error === null) return false;
  if (error.code === '42703') return MISSING_COLUMN_MESSAGES.has(error.message);
  return (
    error.code === 'PGRST204' &&
    error.message ===
      "Could not find the 'crm_search_text' column of 'contacts' in the schema cache"
  );
}

/** Rebuild the same read once for the old column; never retry empty, denied or failed reads. */
export async function compatibleContactSearch<T extends SearchResult>(
  read: (column: ContactSearchColumn) => PromiseLike<T>,
): Promise<T> {
  const result = await read('crm_search_text');
  return result.status === 400 && missingCrmSearchColumn(result.error)
    ? read('search_text')
    : result;
}
