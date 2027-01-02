/**
 * Cleans what is typed in an amount field: digits and one decimal comma, two decimals at most.
 * A dot works as the decimal key too; when both appear the last one is the decimal.
 */
export function cleanAmount(raw: string): string {
  const text = raw.replace(/[^\d.,]/g, '');
  const separator = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'));
  const digits = (part: string): string => part.replace(/\D/g, '');
  const isThousands = text.includes('.') && !text.includes(',') && /^\d{1,3}(\.\d{3})+$/.test(text);
  if (separator === -1 || isThousands) return digits(text).replace(/^0+(?=\d)/, '');

  const whole = digits(text.slice(0, separator)).replace(/^0+(?=\d)/, '') || '0';
  return `${whole},${digits(text.slice(separator + 1)).slice(0, 2)}`;
}

/** Cents of a cleaned amount; 0 when it is empty. */
export function amountToCents(amount: string): number {
  return Math.round(Number(amount.replace(',', '.') || 0) * 100);
}
