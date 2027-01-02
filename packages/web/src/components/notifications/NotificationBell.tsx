import { Bell } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { useUnreadCount } from '../../hooks/useNotifications';
import { Dialog, DialogTrigger } from '../ui/dialog';
import { NotificationPanel } from './NotificationPanel';

const FOCUS =
  'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent';

/** A bell with a counter on small screens; on large ones, the count in words. */
export function NotificationBell(): React.ReactElement {
  const [panelOpen, setPanelOpen] = useState(false);
  const { data } = useUnreadCount();
  const count = data?.count ?? 0;
  const label = count === 0 ? 'Avisos' : `${count} ${count === 1 ? 'aviso' : 'avisos'}`;

  return (
    <Dialog open={panelOpen} onOpenChange={setPanelOpen}>
      <DialogTrigger
        className={`relative flex h-11 min-w-11 items-center justify-center rounded-full bg-surface text-[15px] font-semibold text-ink lg:border lg:border-line lg:px-5 ${FOCUS}`}
        aria-label={count === 0 ? 'Avisos' : `${label} sin leer`}
      >
        <span className="hidden lg:inline">{label}</span>
        <Bell size={20} className="lg:hidden" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -right-[3px] -top-[3px] grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent lg:hidden">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </DialogTrigger>
      {/* Mounted when it opens, to ask for what is new */}
      {panelOpen && <NotificationPanel onClose={() => setPanelOpen(false)} />}
    </Dialog>
  );
}
