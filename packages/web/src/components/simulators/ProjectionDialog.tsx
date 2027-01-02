import type React from 'react';
import { formatMoney } from '../../lib/formatters';
import type { YearlyProjection } from '../../types/api';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

interface ProjectionDialogProps {
  projection: YearlyProjection[];
  onClose: () => void;
}

/** How savings grow: what was put in and what it earned, year by year. */
export function ProjectionDialog({
  projection,
  onClose,
}: ProjectionDialogProps): React.ReactElement {
  const money = (cents: number): string => formatMoney(cents, 'EUR', { decimals: 'never' });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Año a año</DialogTitle>
          <DialogDescription>Lo que tendrías al final de cada año.</DialogDescription>
        </DialogHeader>
        <table className="w-full text-right text-[13px] tabular-nums sm:text-[15px]">
          <thead>
            <tr className="border-b border-line text-[13px] text-ink-2 [&>th]:py-2.5 [&>th]:pl-3 [&>th]:font-medium">
              <th scope="col" className="!pl-0 text-left">
                Año
              </th>
              <th scope="col">Pones</th>
              <th scope="col">Rendimiento</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {projection.map((row) => (
              <tr
                key={row.year}
                className="border-b border-line last:border-0 [&>td]:py-2.5 [&>td]:pl-3"
              >
                <td className="!pl-0 text-left text-ink-2">{row.year}</td>
                <td>{money(row.contributed)}</td>
                <td>{money(row.returns)}</td>
                <td className="font-semibold">{money(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}
