import { useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { useSaveSimulation } from '../../hooks/useSimulators';
import { getApiErrorMessage } from '../../lib/apiError';
import type { SimulationType } from '../../lib/simulations';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

interface SaveSimulationDialogProps {
  type: SimulationType;
  inputs: Record<string, unknown>;
  /** Proposed name */
  name: string;
  onClose: () => void;
}

export function SaveSimulationDialog({
  type,
  inputs,
  name: initialName,
  onClose,
}: SaveSimulationDialogProps): React.ReactElement {
  const [name, setName] = useState(initialName);
  const save = useSaveSimulation();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {save.isSuccess ? (
          <>
            <DialogHeader>
              <DialogTitle>Simulación guardada</DialogTitle>
              <DialogDescription>«{name.trim()}» ya está con las demás.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-2">
              <Button onClick={onClose}>Seguir calculando</Button>
              <Button variant="outline" asChild>
                <Link to="/simulators/saved">Ver guardadas</Link>
              </Button>
            </div>
          </>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim() && !save.isPending) save.mutate({ type, name: name.trim(), inputs });
            }}
          >
            <DialogHeader>
              <DialogTitle>Guardar simulación</DialogTitle>
              <DialogDescription>Ponle un nombre para encontrarla después.</DialogDescription>
            </DialogHeader>
            <label htmlFor="sim-name" className="mb-1.5 block text-[15px] font-semibold">
              Nombre
            </label>
            <Input
              id="sim-name"
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
              autoFocus
            />
            {save.isError && (
              <p role="alert" className="mt-3 text-[15px] font-semibold text-danger">
                {getApiErrorMessage(save.error)}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="mt-5 w-full"
              disabled={!name.trim() || save.isPending}
            >
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
