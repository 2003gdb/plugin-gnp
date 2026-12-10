/** A client's age: from the birth date (YYYY-MM-DD) when known, else the age written in Perfil. */
export function clientAge(
  person: { readonly birth_date?: string | null; readonly age?: number | null },
  today: string,
): number | null {
  const birth = person.birth_date ?? null;
  if (birth === null) return person.age ?? null;
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  // "MM-DD" strings compare in calendar order: one year less until the birthday.
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}
