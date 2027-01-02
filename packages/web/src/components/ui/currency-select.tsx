import * as React from 'react';
import { getCurrencyName, getCurrencyOptions } from '../../lib/currencies';
import { Select, type SelectProps } from './select';

/** The currency of the whole app, such as the one totals are shown in. */
export const CurrencySelect = React.forwardRef<HTMLSelectElement, Omit<SelectProps, 'children'>>(
  (props, ref) => {
    const { common, rest } = React.useMemo(getCurrencyOptions, []);
    const options = (codes: string[]): React.ReactElement[] =>
      codes.map((code) => (
        <option key={code} value={code}>
          {getCurrencyName(code)}
        </option>
      ));
    return (
      <Select ref={ref} {...props}>
        <optgroup label="Más usadas">{options(common)}</optgroup>
        <optgroup label="Todas">{options(rest)}</optgroup>
      </Select>
    );
  },
);
CurrencySelect.displayName = 'CurrencySelect';
