import { Coins, LineChart, TrendingUp, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import BinanceConnectDialog from '../../components/integrations/BinanceConnectDialog';
import { PlanPage } from '../../components/plan/PlanPage';
import { DeleteConfirmDialog } from '../../components/transactions/DeleteConfirmDialog';
import { Button } from '../../components/ui/button';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import {
  useDisconnectIntegration,
  useIntegrations,
  useTriggerSync,
} from '../../hooks/useIntegrations';
import { getApiErrorMessage } from '../../lib/apiError';
import { formatDate } from '../../lib/formatters';
import type { IntegrationStatus } from '../../types/api';

const COMING_SOON: { name: string; description: string; icon: LucideIcon }[] = [
  { name: 'DeGiro', description: 'Acciones y ETF', icon: TrendingUp },
  { name: 'eToro', description: 'Cartera social', icon: Users },
  { name: 'Interactive Brokers', description: 'Acciones de todo el mundo', icon: LineChart },
];

function describe(status: IntegrationStatus | undefined, isSyncing: boolean): string {
  if (!status?.connected) return 'Sin conectar. Trae tus saldos y operaciones de criptomonedas';
  if (isSyncing) return 'Actualizando…';
  if (status.lastSyncStatus === 'error') return 'No se pudo actualizar';
  return status.lastSyncAt
    ? `Conectado. Actualizado ${formatDate(status.lastSyncAt, 'relative')}`
    : 'Conectado. Todavía no se ha actualizado';
}

export default function IntegrationsPage(): React.ReactElement {
  const { data: integrations, isPending, isError, refetch } = useIntegrations();
  const sync = useTriggerSync();
  const disconnect = useDisconnectIntegration();
  const [dialog, setDialog] = useState<'connect' | 'disconnect' | null>(null);

  const binance = integrations?.find((i) => i.provider === 'binance');
  const isConnected = binance?.connected ?? false;
  const isSyncing = isConnected && (binance?.lastSyncStatus === 'pending' || sync.isPending);

  return (
    <PlanPage
      title="Conexiones"
      subtitle="Trae tus inversiones desde otros servicios"
      back={{ to: '/settings', label: 'Ajustes' }}
      isLoading={isPending}
      isError={isError}
      onRetry={() => void refetch()}
    >
      <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-5">
        <SectionCard title="Disponibles">
          <ListRow
            icon={Coins}
            name="Binance"
            meta={describe(binance, isSyncing)}
            fullMeta
            value={isConnected ? undefined : 'Conectar'}
            tone="action"
            onClick={isConnected ? undefined : () => setDialog('connect')}
          />
          {isConnected && (
            <>
              {binance?.lastSyncStatus === 'error' && binance.lastSyncError && (
                <p className="mb-3 rounded-[14px] bg-danger-soft px-4 py-3 text-[15px] text-danger [overflow-wrap:anywhere]">
                  {binance.lastSyncError}
                </p>
              )}
              {sync.isError && (
                <p role="alert" className="mb-3 text-[15px] font-semibold text-danger">
                  {getApiErrorMessage(sync.error)}
                </p>
              )}
              <div className="flex flex-wrap gap-2.5 pt-2">
                <Button
                  variant="outline"
                  disabled={isSyncing}
                  onClick={() => sync.mutate('binance')}
                >
                  {isSyncing ? 'Actualizando…' : 'Actualizar ahora'}
                </Button>
                <Button
                  variant="quiet"
                  className="text-danger"
                  disabled={isSyncing}
                  onClick={() => setDialog('disconnect')}
                >
                  Desconectar
                </Button>
              </div>
            </>
          )}
        </SectionCard>

        <SectionCard title="Más adelante">
          {COMING_SOON.map(({ name, description, icon }) => (
            <ListRow key={name} icon={icon} name={name} meta={description} muted />
          ))}
        </SectionCard>
      </div>

      <BinanceConnectDialog
        open={dialog === 'connect'}
        onOpenChange={(open) => setDialog(open ? 'connect' : null)}
      />
      <DeleteConfirmDialog
        open={dialog === 'disconnect'}
        onOpenChange={(open) => setDialog(open ? 'disconnect' : null)}
        title="¿Desconectar Binance?"
        confirmLabel="Desconectar"
        description="Se borrarán las claves que guardamos. Las inversiones y los movimientos que trajo se quedan."
        isLoading={disconnect.isPending}
        error={disconnect.error ? getApiErrorMessage(disconnect.error) : undefined}
        onConfirm={() => disconnect.mutate('binance', { onSuccess: () => setDialog(null) })}
      />
    </PlanPage>
  );
}
