import { describe, expect, it } from 'vitest';
import { findLocation } from '../navigation';

describe('findLocation', () => {
  it.each([
    ['/dashboard', 'Inicio', 'Inicio'],
    ['/transactions', 'Movimientos', 'Lista'],
    ['/transactions/recurring', 'Plan', 'Pagos fijos'],
    ['/transactions/calendar', 'Plan', 'Pagos fijos'],
    ['/simulators/mortgage', 'Plan', 'Simular'],
    ['/accounts/123', 'Patrimonio', 'Cuentas'],
  ])('places %s in %s / %s', (path, section, tab) => {
    const found = findLocation(path);
    expect(found.section?.label).toBe(section);
    expect(found.tab?.label).toBe(tab);
  });

  it('leaves settings outside the sections', () => {
    expect(findLocation('/settings/profile')).toEqual({});
  });
});
