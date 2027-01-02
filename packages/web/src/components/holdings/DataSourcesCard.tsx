import { useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Plug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { useIntegrations, useTriggerSync } from '../../hooks/useIntegrations';
import { getApiErrorMessage } from '../../lib/apiError';
import { formatDate } from '../../lib/formatters';
import type { IntegrationStatus } from '../../types/api';
import BinanceConnectDialog from '../integrations/BinanceConnectDialog';
import { ListRow } from '../ui/list-row';
import { SectionCard } from '../ui/section-card';
import ImportCsvDialog from './ImportCsvDialog';
import { ImportStatementDialog } from './ImportStatementDialog';

function describeSync(status: IntegrationStatus | undefined): string {
  if (!status) return 'Se actualiza solo';
  if (status.lastSyncStatus === 'pending') return 'Actualizando…';
  if (status.lastSyncStatus === 'error') return 'No se pudo actualizar';
  return status.lastSyncAt
    ? `Actualizado ${formatDate(status.lastSyncAt, 'relative')}`
    : 'Conectado';
}

/** Ways to bring holdings in without typing them. */
export function DataSourcesCard(): React.ReactElement {
  const queryClient = useQueryClient();
  const integrations = useIntegrations();
  const sync = useTriggerSync();
  const [dialog, setDialog] = useState<'binance' | 'statement' | 'csv' | null>(null);

  const binance = integrations.data?.find((i) => i.provider === 'binance' && i.connected);
  const isSyncing = binance?.lastSyncStatus === 'pending' || sync.isPending;

  // The sync runs in the background: show what it brought as soon as it ends
  const wasSyncing = useRef(false);
  useEffect(() => {
    if (wasSyncing.current && !isSyncing) void queryClient.invalidateQueries();
    wasSyncing.current = isSyncing;
  }, [isSyncing, queryClient]);

  return (
    <SectionCard title="Traer datos">
      {integrations.isError ? (
        <ListRow icon={Plug} name="Binance" meta="No se pudo comprobar la conexión" />
      ) : (
        <ListRow
          icon={Plug}
          name="Binance"
          meta={describeSync(binance)}
          value={
            integrations.isPending || isSyncing ? undefined : binance ? 'Actualizar' : 'Conectar'
          }
          tone="action"
          onClick={
            integrations.isPending || isSyncing
              ? undefined
              : () => (binance ? sync.mutate('binance') : setDialog('binance'))
          }
        />
      )}
      <ListRow
        icon={FileSpreadsheet}
        name="DEGIRO o MyInvestor"
        meta="Con la fecha de cada movimiento"
        value="Importar"
        tone="action"
        onClick={() => setDialog('statement')}
      />
      <ListRow
        icon={FileSpreadsheet}
        name="Otro bróker"
        meta="CSV con tus posiciones"
        value="Importar"
        tone="action"
        onClick={() => setDialog('csv')}
      />
      {sync.isError && (
        <p role="alert" className="py-2 text-[15px] font-semibold text-danger">
          {getApiErrorMessage(sync.error)}
        </p>
      )}
      {binance && (
        <Link
          to="/settings/integrations"
          className="inline-flex min-h-11 items-center text-[15px] font-semibold text-accent hover:underline"
        >
          Gestionar conexiones
        </Link>
      )}

      <BinanceConnectDialog
        open={dialog === 'binance'}
        onOpenChange={(open) => setDialog(open ? 'binance' : null)}
      />
      {dialog === 'statement' && <ImportStatementDialog onClose={() => setDialog(null)} />}
      <ImportCsvDialog open={dialog === 'csv'} onOpenChange={(open) => !open && setDialog(null)} />
    </SectionCard>
  );
}
