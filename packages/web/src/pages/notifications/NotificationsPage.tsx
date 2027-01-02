import { Bell, Check } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { NotificationRow } from '../../components/notifications/NotificationRow';
import { DeleteAction } from '../../components/plan/DeleteAction';
import { PlanPage } from '../../components/plan/PlanPage';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { EmptyState } from '../../components/ui/empty-state';
import { SectionCard } from '../../components/ui/section-card';
import {
  useDeleteReadNotifications,
  useMarkAllAsRead,
  useMarkAsRead,
  useNotifications,
  useUnreadCount,
} from '../../hooks/useNotifications';
import { getApiErrorMessage } from '../../lib/apiError';
import { describeNotification } from '../../lib/notifications';

export default function NotificationsPage(): React.ReactElement {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const query = useNotifications({ unreadOnly, page });
  const all = useNotifications({ unreadOnly: false, page: 1 });
  const unread = useUnreadCount();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();
  const deleteRead = useDeleteReadNotifications();

  const notifications = query.data?.data ?? [];
  const totalPages = Math.max(1, query.data?.meta.totalPages ?? 1);
  const total = all.data?.meta.total ?? 0;
  const unreadCount = unread.data?.count ?? 0;
  const hasRead = unread.data !== undefined && total > unreadCount;
  const error = markAsRead.error ?? markAllAsRead.error ?? deleteRead.error;

  // Reading or deleting notices can leave the page it was on empty
  if (query.data && !query.isPlaceholderData && page > totalPages) setPage(totalPages);

  function filter(onlyUnread: boolean): void {
    setUnreadOnly(onlyUnread);
    setPage(1);
  }

  return (
    <PlanPage
      title="Avisos"
      back={{ to: '/dashboard', label: 'Inicio' }}
      action={
        unreadCount > 0
          ? { label: 'Marcar todos como leídos', onClick: () => markAllAsRead.mutate() }
          : undefined
      }
      headline={
        total > 0 && unread.data
          ? unreadCount > 0
            ? {
                value: String(unreadCount),
                text: unreadCount === 1 ? 'aviso sin leer' : 'avisos sin leer',
              }
            : { value: 'Al día', text: 'Has leído todos tus avisos.' }
          : undefined
      }
      isLoading={query.isPending || all.isPending || unread.isPending}
      isError={query.isError || all.isError}
      onRetry={() => {
        void query.refetch();
        void all.refetch();
      }}
    >
      {total === 0 ? (
        <EmptyState
          icon={<Bell className="h-8 w-8" aria-hidden="true" />}
          title="No tienes avisos"
          description="Te avisaremos cuando un presupuesto se acerque a su límite o una inversión llegue al precio que elijas."
        />
      ) : (
        <SectionCard title="Tus avisos" className="max-w-3xl">
          <div role="group" aria-label="Filtrar avisos" className="mb-2 flex flex-wrap gap-2">
            <Chip active={!unreadOnly} onClick={() => filter(false)}>
              Todos
            </Chip>
            <Chip active={unreadOnly} onClick={() => filter(true)}>
              Sin leer
            </Chip>
          </div>

          {error && (
            <p role="alert" className="py-2 text-[15px] font-semibold text-danger">
              {getApiErrorMessage(error)}
            </p>
          )}

          {notifications.length > 0 ? (
            <ul>
              {notifications.map((notification) => (
                <li key={notification._id} className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <NotificationRow notification={notification} />
                  </div>
                  {notification.isRead ? (
                    <span className="-mr-2.5 w-11 shrink-0" />
                  ) : (
                    <Button
                      variant="quiet"
                      size="icon"
                      className="-mr-2.5"
                      aria-label={`Marcar como leído: ${describeNotification(notification).title}`}
                      title="Marcar como leído"
                      disabled={markAsRead.isPending}
                      onClick={() => markAsRead.mutate([notification._id])}
                    >
                      <Check size={20} aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-[15px] text-ink-2">No tienes avisos sin leer.</p>
          )}

          {(totalPages > 1 || hasRead) && (
            <div className="-mx-2 mt-2 flex flex-wrap items-center justify-between gap-x-4 border-t border-line pt-2">
              {totalPages > 1 && (
                <div className="flex items-center gap-1 text-[15px]">
                  <Button
                    variant="quiet"
                    size="inline"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Anterior
                  </Button>
                  <span className="text-ink-2">
                    Página {page} de {totalPages}
                  </span>
                  <Button
                    variant="quiet"
                    size="inline"
                    disabled={page >= totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              )}
              {hasRead && (
                <div className="-mx-3">
                  <DeleteAction
                    label="Eliminar los leídos"
                    what="de tus avisos"
                    description="Solo se quedarán los que no has leído. Esta acción no se puede deshacer."
                    isPending={deleteRead.isPending}
                    onDelete={() => deleteRead.mutate()}
                  />
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}
    </PlanPage>
  );
}
