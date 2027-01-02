import { CURRENCIES } from '@finanzas/shared';
import { capitalise } from './days';

/** Offered first: the ones most users of the app have */
const COMMON = ['EUR', 'USD', 'MXN', 'ARS', 'COP', 'CLP', 'PEN', 'BRL', 'GBP'];

/** "Euro (EUR)" */
export function getCurrencyName(code: string): string {
  try {
    const name = new Intl.DisplayNames('es', { type: 'currency' }).of(code) ?? code;
    return name === code ? code : `${capitalise(name)} (${code})`;
  } catch {
    return code;
  }
}

/** Every currency one can have as their own, the common ones first. */
export function getCurrencyOptions(): { common: string[]; rest: string[] } {
  const all: readonly string[] =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('currency') : CURRENCIES;
  return { common: COMMON, rest: all.filter((code) => !COMMON.includes(code)) };
}
