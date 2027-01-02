import { isAxiosError } from 'axios';

/** User-facing text for the error codes the API returns (its own messages are in English). */
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  EMAIL_ALREADY_EXISTS: 'Ya existe una cuenta con ese correo electrónico.',
  INVALID_PASSWORD: 'La contraseña actual no es correcta.',
  INVALID_TOTP: 'El código no es correcto o ha caducado. Inténtalo de nuevo.',
  INVALID_TEMP_TOKEN: 'La verificación ha caducado. Vuelve a iniciar sesión.',
  INVALID_RESET_TOKEN: 'El enlace para restablecer la contraseña no es válido o ha caducado.',
  INVALID_VERIFICATION_TOKEN: 'El enlace de verificación no es válido o ha caducado.',
  TWO_FACTOR_ALREADY_ENABLED: 'La verificación en dos pasos ya está activada.',
  TWO_FACTOR_NOT_SETUP: 'Primero tienes que configurar la verificación en dos pasos.',
  ACCOUNT_NOT_FOUND: 'No se ha encontrado la cuenta.',
  CATEGORY_HAS_TRANSACTIONS: 'No se puede eliminar: tiene transacciones asociadas.',
  TRANSACTION_NOT_FOUND: 'No se ha encontrado la transacción.',
  SAME_ACCOUNT_TRANSFER: 'Las cuentas de origen y destino no pueden ser la misma.',
  CURRENCY_MISMATCH: 'El archivo y la cuenta están en monedas distintas.',
  IMPORTED_HOLDING:
    'Esta inversión viene de un archivo y no se puede cambiar de cuenta. Elimínala e importa el archivo en la otra.',
  INVALID_IMAGE: 'El archivo no es una imagen válida.',
  RATES_UNAVAILABLE: 'Los tipos de cambio no están disponibles en este momento.',
  RATE_LIMIT_EXCEEDED: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  VALIDATION_ERROR: 'Revisa los datos introducidos.',
};

const NETWORK_MESSAGE = 'No se pudo conectar con el servidor. Comprueba tu conexión.';
const SERVER_MESSAGE = 'Ha ocurrido un error en el servidor. Inténtalo más tarde.';
const DEFAULT_MESSAGE = 'No se pudo completar la operación. Inténtalo de nuevo.';

export function getApiErrorCode(error: unknown): string | undefined {
  if (!isAxiosError(error)) return undefined;
  const data = error.response?.data as { error?: { code?: unknown } } | undefined;
  const code = data?.error?.code;
  return typeof code === 'string' ? code : undefined;
}

export function getApiErrorStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

/** Translates any request failure into something we can show as is. */
export function getApiErrorMessage(error: unknown): string {
  if (!isAxiosError(error)) return DEFAULT_MESSAGE;
  if (!error.response) return NETWORK_MESSAGE;

  const known = MESSAGES[getApiErrorCode(error) ?? ''];
  if (known) return known;
  return error.response.status >= 500 ? SERVER_MESSAGE : DEFAULT_MESSAGE;
}
