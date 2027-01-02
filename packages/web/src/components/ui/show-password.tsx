import type React from 'react';
import { Button } from './button';

interface ShowPasswordProps {
  shown: boolean;
  onChange: (shown: boolean) => void;
  /** When the form has more than one */
  plural?: boolean;
}

/** Shows or hides the passwords of a form. */
export function ShowPassword({
  shown,
  onChange,
  plural = false,
}: ShowPasswordProps): React.ReactElement {
  const verb = shown ? 'Ocultar' : 'Mostrar';
  return (
    <Button
      type="button"
      variant="quiet"
      size="inline"
      className="-ml-2"
      aria-label={`${verb} ${plural ? 'las contraseñas' : 'la contraseña'}`}
      onClick={() => onChange(!shown)}
    >
      {verb}
    </Button>
  );
}
