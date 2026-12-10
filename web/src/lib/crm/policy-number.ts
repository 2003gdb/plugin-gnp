/** "0000000071234567" -> "71234567". GNP pads policy numbers with zeros; agents copy and search without them. */
export function formatPolicyNumber(value: string): string {
  const trimmed = value.trim();
  const stripped = trimmed.replace(/^0+/, '');
  return stripped === '' ? trimmed : stripped;
}
