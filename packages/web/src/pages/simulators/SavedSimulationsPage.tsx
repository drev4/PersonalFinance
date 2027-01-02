import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { downloadSimulationPdf } from '../../api/simulators.api';
import { DeleteConfirmDialog } from '../../components/transactions/DeleteConfirmDialog';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { EmptyState } from '../../components/ui/empty-state';
import { Skeleton } from '../../components/ui/skeleton';
import { TopBar } from '../../components/ui/TopBar';
import { useDeleteSimulation, useSavedSimulations } from '../../hooks/useSimulators';
import { formatDate } from '../../lib/formatters';
import { fromApiInputs, simulate, SIMULATIONS } from '../../lib/simulations';
import type { SavedSimulation } from '../../types/api';

async function downloadPdf(saved: SavedSimulation): Promise<void> {
  const url = URL.createObjectURL(await downloadSimulationPdf(saved._id));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${saved.name}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SavedSimulationsPage(): React.ReactElement {
  const navigate = useNavigate();
  const query = useSavedSimulations();
  const remove = useDeleteSimulation();
  const [filter, setFilter] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedSimulation | null>(null);
  const [hasPdfError, setHasPdfError] = useState(false);

  const saved = query.data ?? [];
  const present = SIMULATIONS.filter((s) => saved.some((item) => item.type === s.type));
  const shown = saved.filter((item) => !filter || item.type === filter);

  return (
    <div className="animate-fade-in">
      <TopBar title="Simulaciones guardadas" back={{ to: '/simulators', label: 'Simular' }} />
      <div className="px-4 pb-10 lg:px-11">
        {query.isError ? (
          <div role="alert" className="rounded-card bg-surface p-6">
            <p className="mb-4 text-[15px] text-ink-2">No se pudieron cargar tus simulaciones.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : query.isPending ? (
          <div role="status" aria-label="Cargando">
            <Skeleton className="h-40 rounded-card" />
          </div>
        ) : saved.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-8 w-8" aria-hidden="true" />}
            title="Todavía no has guardado ninguna"
            description="Guarda un cálculo y lo tendrás aquí para compararlo o descargarlo en PDF."
            action={{ label: 'Calcular algo', onClick: () => navigate('/simulators') }}
          />
        ) : (
          <>
            {present.length > 1 && (
              <div role="group" aria-label="Tipo" className="mb-5 flex flex-wrap gap-2">
                <Chip active={!filter} onClick={() => setFilter(null)}>
                  Todas
                </Chip>
                {present.map((s) => (
                  <Chip key={s.type} active={filter === s.type} onClick={() => setFilter(s.type)}>
                    {s.label}
                  </Chip>
                ))}
              </div>
            )}
            {hasPdfError && (
              <p role="alert" className="mb-4 text-[15px] font-semibold text-danger">
                No se pudo descargar el PDF. Vuelve a intentarlo en un momento.
              </p>
            )}
            <ul className="grid gap-3">
              {shown.map((item) => {
                const simulation = SIMULATIONS.find((s) => s.type === item.type);
                if (!simulation) return null;
                const result = simulate(simulation.type, fromApiInputs(simulation, item.inputs));
                return (
                  <li
                    key={item._id}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card bg-surface p-[18px] text-ink sm:px-6"
                  >
                    <div className="min-w-0 flex-1 basis-64">
                      <h2 className="text-lg font-semibold leading-[1.3] [overflow-wrap:anywhere]">
                        {item.name}
                      </h2>
                      <p className="text-[13px] text-ink-2">
                        {simulation.label} · {formatDate(item.createdAt, 'long')}
                      </p>
                      <p className="mt-1 text-[15px]">
                        {result.label}: <b className="font-semibold">{result.figure}</b>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        variant="outline"
                        aria-label={`Abrir ${item.name}`}
                        onClick={() =>
                          navigate(`/simulators/${simulation.slug}`, {
                            state: { savedInputs: item.inputs },
                          })
                        }
                      >
                        Abrir
                      </Button>
                      <Button
                        variant="quiet"
                        size="inline"
                        aria-label={`Descargar ${item.name} en PDF`}
                        onClick={() => {
                          setHasPdfError(false);
                          downloadPdf(item).catch(() => setHasPdfError(true));
                        }}
                      >
                        PDF
                      </Button>
                      <Button
                        variant="quiet"
                        size="inline"
                        className="text-danger"
                        aria-label={`Eliminar ${item.name}`}
                        onClick={() => setDeleting(item)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <DeleteConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={() =>
          deleting && remove.mutate(deleting._id, { onSuccess: () => setDeleting(null) })
        }
        title="¿Eliminar esta simulación?"
        description={deleting?.name ?? ''}
        isLoading={remove.isPending}
      />
    </div>
  );
}
