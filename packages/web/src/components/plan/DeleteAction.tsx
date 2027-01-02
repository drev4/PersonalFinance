import { useState } from 'react';
import type React from 'react';
import { DeleteConfirmDialog } from '../transactions/DeleteConfirmDialog';
import { Button } from '../ui/button';

interface DeleteActionProps {
  /** What the button does, when it is not deleting */
  label?: string;
  /** "la meta «Viaje»" */
  what: string;
  description: string;
  isPending: boolean;
  /** Why it could not be done */
  error?: string;
  onDelete: () => void;
}

/** "Eliminar" on the left of an edit form, with its confirmation. */
export function DeleteAction({
  label = 'Eliminar',
  what,
  description,
  isPending,
  error,
  onDelete,
}: DeleteActionProps): React.ReactElement {
  const [isConfirming, setIsConfirming] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="quiet"
        className="text-danger sm:mr-auto"
        onClick={() => setIsConfirming(true)}
      >
        {label}
      </Button>
      <DeleteConfirmDialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
        onConfirm={onDelete}
        title={`¿${label} ${what}?`}
        confirmLabel={label}
        description={description}
        isLoading={isPending}
        error={error}
      />
    </>
  );
}
