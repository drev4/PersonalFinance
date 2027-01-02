import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useState } from 'react';
import type React from 'react';
import { capitalise } from '../../lib/days';
import { monthPeriod } from '../../lib/period';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';
import { Select } from '../ui/select';

const YEARS = 5;

interface ReportDialogProps {
  onClose: () => void;
  isPending: boolean;
  onPdf: (year: number, month?: number) => void;
  onCsv: (from: string, to: string) => void;
}

/** Downloads the report or the movements of any month or year. */
export function ReportDialog({
  onClose,
  isPending,
  onPdf,
  onCsv,
}: ReportDialogProps): React.ReactElement {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  /** 1 to 12; 0 is the whole year */
  const [month, setMonth] = useState(now.getMonth() + 1);

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogTitle className="mb-5">Descargar otro periodo</DialogTitle>
        <div className="mb-5 grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="report-month">Mes</Label>
            <Select
              id="report-month"
              className="mt-1.5"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
            >
              <option value={0}>Todo el año</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {capitalise(format(new Date(2000, i, 1), 'MMMM', { locale: es }))}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="report-year">Año</Label>
            <Select
              id="report-year"
              className="mt-1.5"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {Array.from({ length: YEARS }, (_, i) => now.getFullYear() - i).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid gap-2.5">
          <Button disabled={isPending} onClick={() => onPdf(year, month || undefined)}>
            Resumen en PDF
          </Button>
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => {
              const period = monthPeriod(new Date(year, month - 1, 1));
              if (month === 0) onCsv(`${year}-01-01`, `${year}-12-31`);
              else onCsv(period.from, period.to);
            }}
          >
            Movimientos en CSV
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
