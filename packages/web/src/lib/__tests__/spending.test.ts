import { describe, expect, it } from 'vitest';
import { compareCategories, getComparison, getHeadline, getSavedByMonth } from '../spending';

const item = (categoryId: string, total: number) => ({
  categoryId,
  total,
  name: categoryId,
  color: '',
  icon: '',
  percentage: 0,
});

describe('getComparison', () => {
  it('compares with the same days of the previous month', () => {
    expect(getComparison('month', new Date(2027, 0, 14))).toEqual({
      current: { from: '2027-01-01', to: '2027-01-14' },
      previous: { from: '2026-12-01', to: '2026-12-14' },
      currentName: 'enero',
      previousName: 'diciembre',
    });
    expect(getComparison('month', new Date(2027, 2, 31)).previous.to).toBe('2027-02-28');
  });

  it('compares with the same days of the previous year', () => {
    const { previous, currentName } = getComparison('year', new Date(2027, 0, 14));
    expect(previous).toEqual({ from: '2026-01-01', to: '2026-01-14' });
    expect(currentName).toBe('2027');
  });
});

describe('getHeadline', () => {
  const comparison = getComparison('month', new Date(2027, 0, 14));
  const headline = (spent: number, before: number): string =>
    getHeadline(spent, before, comparison, 'EUR').replace(/\s/g, ' ');

  it('says how the spending is going', () => {
    expect(headline(68440, 77640)).toBe(
      'Llevas gastados 684,40 € en enero, 92 € menos que en diciembre a estas alturas.',
    );
    expect(headline(68440, 0)).toBe('Llevas gastados 684,40 € en enero.');
    expect(headline(0, 500)).toBe('Aún no has gastado nada en enero.');
  });
});

describe('compareCategories', () => {
  it('marks only the categories that clearly went up', () => {
    const result = compareCategories(
      [item('up', 18650), item('slightly', 10500), item('down', 5000), item('new', 900)],
      [item('up', 14850), item('slightly', 10000), item('down', 7000)],
      'diciembre',
      'EUR',
    );
    expect(result.map((r) => [r.detail?.replace(/\s/g, ' '), r.isHigher])).toEqual([
      ['38 € más que en diciembre', true],
      ['5 € más que en diciembre', false],
      ['20 € menos que en diciembre', false],
      ['Nada en diciembre a estas alturas', false],
    ]);
  });
});

it('compares nothing without an earlier period', () => {
  expect(compareCategories([item('new', 900)], [], '2026', 'EUR')[0]).toMatchObject({
    detail: undefined,
    isHigher: false,
  });
});

describe('getSavedByMonth', () => {
  it('leaves out this month and fills the gaps', () => {
    const month = (name: string, income: number, expenses: number) => ({
      month: name,
      income,
      expenses,
      net: income - expenses,
    });
    expect(
      getSavedByMonth(
        [month('2026-10', 100, 40), month('2026-12', 50, 80), month('2027-01', 9, 1)],
        new Date(2027, 0, 14),
        5,
      ),
    ).toEqual([
      { month: '2026-10', saved: 60 },
      { month: '2026-11', saved: 0 },
      { month: '2026-12', saved: -30 },
    ]);
  });
});
