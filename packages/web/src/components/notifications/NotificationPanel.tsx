import type React from 'react';
import { Link } from 'react-router-dom';
import { useMarkAllAsRead, useNotifications } from '../../hooks/useNotifications';
import { getApiErrorMessage } from '../../lib/apiError';
import { Button } from '../ui/button';
import { DialogClose, DialogContent, DialogTitle } from '../ui/dialog';
import { Skeleton } from '../ui/skeleton';
import { NotificationRow } from './NotificationRow';

/** What is left to read, under the button that opens it; the rest is in its page. */
export function NotificationPanel({ onClose }: { onClose: () => void }): React.ReactElement {
  const { data, isError, refetch } = useNotifications({ unreadOnly: true, page: 1 });
  const markAllAsRead = useMarkAllAsRead();
  const notifications = data?.data ?? [];

  return (
    <DialogContent
      hideClose
      aria-describedby={undefined}
      className="flex max-w-[440px] flex-col px-6 pb-4 pt-5 lg:left-auto lg:right-11 lg:top-[84px] lg:max-h-[calc(100vh-104px)] lg:translate-x-0 lg:translate-y-0"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <DialogTitle className="text-ink">Avisos</DialogTitle>
        <DialogClose asChild>
          <Button variant="quiet" size="inline" className="-mr-2">
            Cerrar
          </Button>
        </DialogClose>
      </div>

      {/* The padding keeps the focus outline of the rows inside */}
      <div className="-mx-2 min-h-0 overflow-y-auto px-2">
        {data ? (
          notifications.length > 0 ? (
            notifications.map((notification) => (
              <NotificationRow
                key={notification._id}
                notification={notification}
                onOpen={onClose}
              />
            ))
          ) : (
            <p className="py-4 text-[15px] text-ink-2">No tienes avisos sin leer.</p>
          )
        ) : isError ? (
          <div role="alert" className="flex items-center justify-between gap-4 py-2 text-[15px]">
            No se pudieron cargar.
            <Button variant="quiet" size="inline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </div>
        ) : (
          <div role="status" aria-label="Cargando avisos">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex min-h-16 items-center gap-3.5">
                <Skeleton className="h-[42px] w-[42px] rounded-[14px]" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))}
          </div>
        )}
      </div>

      {markAllAsRead.isError && (
        <p role="alert" className="pt-2 text-[15px] font-semibold text-danger">
          {getApiErrorMessage(markAllAsRead.error)}
        </p>
      )}
      <div className="-mx-2 mt-2 flex flex-wrap justify-between border-t border-line pt-2">
        <Button asChild variant="quiet" size="inline">
          <Link to="/notifications" onClick={onClose}>
            Ver todos
          </Link>
        </Button>
        {notifications.length > 0 && (
          <Button
            variant="quiet"
            size="inline"
            disabled={markAllAsRead.isPending}
            onClick={() => markAllAsRead.mutate()}
          >
            Marcar todos como leídos
          </Button>
        )}
      </div>
    </DialogContent>
  );
}
