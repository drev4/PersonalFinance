import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AUTH_LINK, AuthFooter, AuthLayout } from '../../components/auth/AuthLayout';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Form } from '../../components/ui/form';
import { FormTextField } from '../../components/ui/form-text-field';
import { ShowPassword } from '../../components/ui/show-password';
import { useResetPassword } from '../../hooks/useAuth';
import { newPasswordSchema, PASSWORD_HINT } from '../../lib/passwordSchema';
import { useUiStore } from '../../stores/uiStore';

const resetPasswordSchema = z
  .object({
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage(): React.ReactElement {
  const [showPasswords, setShowPasswords] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const setLoginNotice = useUiStore((s) => s.setLoginNotice);
  const token = searchParams.get('token');
  const reset = useResetPassword();

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  if (!token) {
    return (
      <AuthLayout
        title="Este enlace no sirve"
        intro="Está incompleto o ha caducado. Pide uno nuevo."
      >
        <Button asChild size="lg">
          <Link to="/forgot-password">Pedir otro enlace</Link>
        </Button>
      </AuthLayout>
    );
  }

  function onSubmit({ newPassword }: ResetPasswordFormValues): void {
    if (!token) return;
    reset.mutate(
      { token, newPassword },
      {
        onSuccess: () => {
          setLoginNotice('Contraseña cambiada. Entra con la nueva.');
          navigate('/login');
        },
      },
    );
  }

  const passwordType = showPasswords ? 'text' : 'password';
  return (
    <AuthLayout title="Pon una contraseña nueva">
      {reset.isError && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>
            {reset.error.message}{' '}
            <Link to="/forgot-password" className="font-semibold underline">
              Pedir otro enlace
            </Link>
          </AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form noValidate onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}>
          <div className="grid gap-5">
            <FormTextField
              control={form.control}
              name="newPassword"
              label="Contraseña nueva"
              hint={PASSWORD_HINT}
              type={passwordType}
              autoComplete="new-password"
              disabled={reset.isPending}
            />
            <FormTextField
              control={form.control}
              name="confirmPassword"
              label="Repite la contraseña"
              type={passwordType}
              autoComplete="new-password"
              disabled={reset.isPending}
            />
          </div>
          <div className="mb-5 mt-1">
            <ShowPassword plural shown={showPasswords} onChange={setShowPasswords} />
          </div>
          <Button type="submit" size="lg" className="w-full" isLoading={reset.isPending}>
            Cambiar contraseña
          </Button>
        </form>
      </Form>
      <AuthFooter>
        <Link to="/login" className={AUTH_LINK}>
          Volver a entrar
        </Link>
      </AuthFooter>
    </AuthLayout>
  );
}
