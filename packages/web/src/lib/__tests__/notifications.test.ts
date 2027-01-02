import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppNotification } from '../../types/api';
import { describeNotification, getNotificationAction, getNotificationDay } from '../notifications';

const notice: AppNotification = {
  _id: 'n1',
  userId: 'u1',
  type: 'budget_warning',
  title: 'Alerta de presupuesto',
  message: 'Mensual — Ocio: 93% usado',
  isRead: false,
  createdAt: '2027-01-14T10:00:00Z',
};

describe('getNotificationAction', () => {
  it('leads to where the notice is dealt with', () => {
    expect(getNotificationAction(notice)).toEqual({ label: 'Ajustar', to: '/budgets' });
  });

  it('follows the page a notice asks for, never another site', () => {
    const withUrl = (url: string) =>
      getNotificationAction({ ...notice, data: { action_url: url } })?.to;
    expect(withUrl('/goals')).toBe('/goals');
    expect(withUrl('//evil.example')).toBe('/budgets');
    expect(withUrl('/\\evil.example')).toBe('/budgets');
    expect(withUrl('https://evil.example')).toBe('/budgets');
  });

  it('has nothing to offer for an unknown kind', () => {
    const type = 'from_the_future' as AppNotification['type'];
    expect(getNotificationAction({ ...notice, type })).toBeUndefined();
  });
});

describe('getNotificationDay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 14, 9)); // Thursday
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const day = (date: number, hour = 12) =>
    getNotificationDay(new Date(2027, 0, date, hour).toISOString());

  it('goes from today to the date', () => {
    expect(day(14, 0)).toBe('Hoy');
    expect(day(13, 23)).toBe('Ayer');
    expect(day(11)).toBe('Lunes');
    expect(day(8)).toBe('Viernes');
    expect(day(7)).toBe('7 de enero');
  });
});

describe('describeNotification', () => {
  it('tells a price alert with its figures', () => {
    const alert: AppNotification = {
      ...notice,
      type: 'price_alert',
      data: {
        symbol: 'VWCE',
        condition: 'below',
        targetPrice: 11000,
        currentPrice: 10850,
        currency: 'EUR',
      },
    };
    const { title, message } = describeNotification(alert);
    expect(title).toMatch(/^VWCE ha bajado de 110\s€$/);
    expect(message).toMatch(/^Estaba a 108,50\s€$/);
  });

  it('keeps the text of the rest, and of an alert without figures', () => {
    expect(describeNotification(notice).title).toBe('Alerta de presupuesto');
    expect(describeNotification({ ...notice, type: 'price_alert' }).message).toBe(notice.message);
  });
});
