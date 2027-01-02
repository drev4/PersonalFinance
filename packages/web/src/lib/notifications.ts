import { differenceInCalendarDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { AppNotification, NotificationType } from '../types/api';
import { capitalise, getDayLabel } from './days';
import { formatMoney } from './formatters';

/** Where each kind of notice is dealt with, and the verb that says so */
const ACTIONS: Record<NotificationType, { label: string; to: string }> = {
  budget_warning: { label: 'Ajustar', to: '/budgets' },
  budget_exceeded: { label: 'Ajustar', to: '/budgets' },
  recurring_due: { label: 'Ver', to: '/transactions/recurring' },
  sync_error: { label: 'Revisar', to: '/settings/integrations' },
  price_alert: { label: 'Ver', to: '/holdings' },
  goal_reached: { label: 'Ver', to: '/goals' },
  report_ready: { label: 'Ver', to: '/reports' },
};

/** Undefined for a kind this version of the app does not know. */
export function getNotificationAction({
  type,
  data,
}: AppNotification): { label: string; to: string } | undefined {
  const url = data?.['action_url'];
  const action = ACTIONS[type] as { label: string; to: string } | undefined;
  // Only pages of the app
  if (typeof url === 'string' && /^\/(?![/\\])/.test(url)) {
    return { label: action?.label ?? 'Ver', to: url };
  }
  return action;
}

/** "Hoy", "Ayer", the weekday within the last week, or the date */
export function getNotificationDay(createdAt: string): string {
  const date = new Date(createdAt);
  const days = differenceInCalendarDays(new Date(), date);
  return days > 1 && days < 7
    ? capitalise(format(date, 'EEEE', { locale: es }))
    : getDayLabel(format(date, 'yyyy-MM-dd'));
}

/** Price alerts bring their figures, so they can be told in words; the rest come written. */
export function describeNotification({ type, title, message, data }: AppNotification): {
  title: string;
  message: string;
} {
  const { symbol, condition, targetPrice, currentPrice, currency } = data ?? {};
  if (
    type === 'price_alert' &&
    typeof symbol === 'string' &&
    typeof targetPrice === 'number' &&
    typeof currentPrice === 'number' &&
    typeof currency === 'string' &&
    (condition === 'above' || condition === 'below')
  ) {
    const verb = condition === 'above' ? 'ha pasado de' : 'ha bajado de';
    return {
      title: `${symbol} ${verb} ${formatMoney(targetPrice, currency, { decimals: 'auto' })}`,
      message: `Estaba a ${formatMoney(currentPrice, currency)}`,
    };
  }
  return { title, message };
}
