import { describe, expect, it } from 'vitest';
import {
  fromApiInputs,
  getInitialValues,
  reconcile,
  simulate,
  SIMULATIONS,
  toApiInputs,
  type Simulation,
  type SimulationForm,
  type SimulationType,
} from '../simulations';

const find = (type: SimulationType): Simulation => SIMULATIONS.find((s) => s.type === type)!;
const formOf = (type: SimulationType, data: Partial<SimulationForm> = {}): SimulationForm => ({
  values: getInitialValues(find(type)),
  hasExtra: false,
  strategy: 'reduce_term',
  ...data,
});

describe('simulate', () => {
  it('matches the figures of the design for a mortgage', () => {
    const result = simulate('mortgage', formOf('mortgage'));
    expect(result.figure).toMatch(/^948\s€$/);
    expect(result.split?.map((part) => Math.round(part.value / 100))).toEqual([200000, 84527]);
  });

  it('joins both parts of a mixed mortgage in one schedule', () => {
    const { schedule } = simulate('mortgage', formOf('mortgage', { hasExtra: true }));
    expect(schedule).toHaveLength(300);
    expect(schedule?.[120]?.month).toBe(121);
    expect(schedule?.[299]?.balance).toBe(0);
  });

  it('counts the fees in the TAE only once added', () => {
    expect(simulate('loan', formOf('loan')).notes[0]).toContain('8,3 %');
    expect(simulate('loan', formOf('loan', { hasExtra: true })).notes[0]).toContain('9,04 %');
  });

  it('ends the debt when everything is paid early', () => {
    const values = { remainingPrincipal: 5000, remainingMonths: 24, currentRate: 5 };
    const form = formOf('early_repayment', { values: { ...values, extraPayment: 5000 } });
    expect(simulate('early_repayment', form).figure).toBe('Terminas ya');
  });

  it('asks for nothing when the savings already cover the retirement', () => {
    const form = formOf('retirement');
    form.values['currentSavings'] = 500000;
    expect(simulate('retirement', form).figure).toMatch(/^0\s€$/);
  });
});

describe('saved simulations', () => {
  it.each(SIMULATIONS.map((s) => s.type))('opens a saved %s as it was', (type) => {
    const form = formOf(type, {
      hasExtra: find(type).extra?.mode === 'optional',
      strategy: type === 'early_repayment' ? 'reduce_quota' : 'reduce_term',
    });
    expect(fromApiInputs(find(type), toApiInputs(find(type), form))).toEqual(form);
  });

  it('sends amounts in cents and leaves out what was not added', () => {
    const inputs = toApiInputs(find('mortgage'), formOf('mortgage'));
    expect(inputs).toMatchObject({ principal: 20000000, years: 25 });
    expect(inputs).not.toHaveProperty('fixedYears');
  });

  it('reads the older ones, saved in euros', () => {
    const old = { principal: 150000, years: 20, annualRate: 2, isMixed: false, fixedYears: 5 };
    const form = fromApiInputs(find('mortgage'), old);
    expect(form.values['principal']).toBe(150000);
    expect(form.hasExtra).toBe(false);
  });
});

describe('reconcile', () => {
  it('moves the other value, not the one being changed', () => {
    const values = { years: 10, fixedYears: 15 };
    expect(reconcile('mortgage', values, 'years')).toEqual({ years: 10, fixedYears: 9 });
    expect(reconcile('mortgage', values, 'fixedYears')).toEqual({ years: 16, fixedYears: 15 });
  });
});
