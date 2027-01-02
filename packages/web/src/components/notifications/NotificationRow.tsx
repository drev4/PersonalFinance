import {
  Bell,
  CalendarClock,
  PieChart,
  FileText,
  RefreshCw,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type React from 'react';
import { useMarkAsRead } from '../../hooks/useNotifications';
import {
  describeNotification,
  getNotificationAction,
  getNotificationDay,
} from '../../lib/notifications';
import type { AppNotification, NotificationType } from '../../types/api';
import { ListRow } from '../ui/list-row';

const ICONS: Record<NotificationType, LucideIcon> = {
  budget_warning: PieChart,
  budget_exceeded: PieChart,
  recurring_due: CalendarClock,
  sync_error: RefreshCw,
  price_alert: TrendingUp,
  goal_reached: Trophy,
  report_ready: FileText,
};

interface NotificationRowProps {
  notification: AppNotification;
  onOpen?: () => void;
}

/** A notice that leads to where it is dealt with; opening it marks it as read. */
export function NotificationRow({
  notification,
  onOpen,
}: NotificationRowProps): React.ReactElement {
  const markAsRead = useMarkAsRead();
  const { title, message } = describeNotification(notification);
  const action = getNotificationAction(notification);
  const icon = (ICONS[notification.type] as LucideIcon | undefined) ?? Bell;

  return (
    <ListRow
      icon={icon}
      name={title}
      meta={
        <>
          {!notification.isRead && <span className="sr-only">Sin leer · </span>}
          {getNotificationDay(notification.createdAt)} · {message}
        </>
      }
      fullMeta
      value={action?.label}
      tone="action"
      muted={notification.isRead}
      to={action?.to}
      onClick={
        action
          ? () => {
              if (!notification.isRead) markAsRead.mutate([notification._id]);
              onOpen?.();
            }
          : undefined
      }
    />
  );
}
