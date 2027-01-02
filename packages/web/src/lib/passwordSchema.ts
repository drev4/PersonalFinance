import { z } from 'zod';

export const PASSWORD_HINT = 'Mínimo 8 caracteres, con una mayúscula y un número.';

/** What the API asks of a new password. */
export const newPasswordSchema = z
  .string()
  .min(1, 'La contraseña es requerida')
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[A-Z]/, 'La contraseña debe contener al menos una mayúscula')
  .regex(/[0-9]/, 'La contraseña debe contener al menos un número');
