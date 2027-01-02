import { Download } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { formatMoney } from '../../lib/formatters';
import type { AmortizationRow } from '../../types/api';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

const PAGE_SIZE = 24;

function downloadCsv(schedule: AmortizationRow[]): void {
  const header = 'Mes,Cuota,Intereses,Amortización,Capital Pendiente\n';
  const rows = schedule
    .map((r) =>
      [
        r.month,
        ...[r.payment, r.interest, r.principal, r.balance].map((c) => (c / 100).toFixed(2)),
      ].join(','),
    )
    .join('\n');
  const url = URL.createObjectURL(new Blob([header + rows], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cuotas.csv';
  a.click();
  URL.revokeObjectURL(url);
}

interface ScheduleDialogProps {
  title: string;
  schedule: AmortizationRow[];
  currency: string;
  onClose: () => void;
}

/** Every payment of a loan: how much is interest and how much is left to pay. */
export function ScheduleDialog({
  title,
  schedule,
  currency,
  onClose,
}: ScheduleDialogProps): React.ReactElement {
  const [shown, setShown] = useState(PAGE_SIZE);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="pr-8">{title}</DialogTitle>
          <DialogDescription>
            {schedule.length === 1 ? '1 cuota' : `${schedule.length} cuotas`}
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-[13px] tabular-nums sm:text-[15px]">
            <thead>
              <tr className="border-b border-line text-[13px] text-ink-2 [&>th]:py-2.5 [&>th]:pl-3 [&>th]:font-medium">
                <th scope="col" className="!pl-0 text-left">
                  Mes
                </th>
                <th scope="col">Cuota</th>
                <th scope="col">Intereses</th>
                <th scope="col" className="max-sm:hidden">
                  Devuelves
                </th>
                <th scope="col">Queda</th>
              </tr>
            </thead>
            <tbody>
              {schedule.slice(0, shown).map((row) => (
                <tr
                  key={row.month}
                  className="border-b border-line last:border-0 [&>td]:whitespace-nowrap [&>td]:py-2.5 [&>td]:pl-3"
                >
                  <td className="!pl-0 text-left text-ink-2">{row.month}</td>
                  <td className="font-semibold">{formatMoney(row.payment, currency)}</td>
                  <td>{formatMoney(row.interest, currency)}</td>
                  <td className="max-sm:hidden">{formatMoney(row.principal, currency)}</td>
                  <td>{formatMoney(row.balance, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-2">
          {shown < schedule.length ? (
            <Button variant="outline" onClick={() => setShown(schedule.length)}>
              Ver las {schedule.length}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="quiet" size="inline" onClick={() => downloadCsv(schedule)}>
            <Download size={18} aria-hidden="true" />
            Descargar CSV
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
