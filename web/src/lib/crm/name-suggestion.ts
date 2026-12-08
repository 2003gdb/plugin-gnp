export function suggestNameParts(name: string): [string, string, string] {
  const words = name.trim().split(/\s+/u);
  if (words.length < 2) return [words[0] ?? '', '', ''];

  function takeSurname(): string {
    const parts = [words.pop() ?? ''];
    while (words.length > 1 && /^(?:de|del|la|las|los)$/iu.test(words.at(-1) ?? '')) {
      parts.unshift(words.pop() ?? '');
    }
    return parts.join(' ');
  }

  const last = takeSurname();
  if (words.length < 2) return [words.join(' '), last, ''];
  const first = takeSurname();
  return [words.join(' '), first, last];
}
