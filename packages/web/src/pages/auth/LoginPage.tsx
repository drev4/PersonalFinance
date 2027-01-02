import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { AUTH_LINK, AuthFooter, AuthLayout } from '../../components/auth/AuthLayout';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Form } from '../../components/ui/form';
import { FormTextField } from '../../components/ui/form-text-field';
import { ShowPassword } from '../../components/ui/show-password';
import { useLogin, useCompleteTwoFactorLogin } from '../../hooks/useAuth';
import { useUiStore } from '../../stores/uiStore';

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'El correo electrónico es requerido')
    .email('Ingresa un correo electrónico válido'),
  password: z
    .string()
    .min(1, 'La contraseña es requerida')
    .min(8, 'La contraseña debe tener al menos 8 caracteres'),
});

const totpSchema = z.object({
  totpCode: z.string().regex(/^\d{6}$/, 'El código debe tener 6 dígitos'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type TotpFormValues = z.infer<typeof totpSchema>;

function TwoFactorStep({
  tempToken,
  onBack,
}: {
  tempToken: string;
  onBack: () => void;
}): React.ReactElement {
  const verify = useCompleteTwoFactorLogin();
  const form = useForm<TotpFormValues>({
    resolver: zodResolver(totpSchema),
    defaultValues: { totpCode: '' },
  });

  return (
    <AuthLayout
      title="Verificación en dos pasos"
      intro="Abre tu app de autenticación e introduce el código de 6 dígitos."
    >
      {verify.isError && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{verify.error.message}</AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) =>
            void form.handleSubmit(({ totpCode }) => verify.mutate({ tempToken, totpCode }))(e)
          }
        >
          <FormTextField
            control={form.control}
            name="totpCode"
            label="Código"
            inputMode="numeric"
            placeholder="000000"
            maxLength={6}
            autoFocus
            autoComplete="one-time-code"
            className="text-2xl tracking-[0.3em] tabular-nums"
            disabled={verify.isPending}
          />
          <Button type="submit" size="lg" isLoading={verify.isPending}>
            Verificar
          </Button>
        </form>
      </Form>
      <AuthFooter>
        <button type="button" onClick={onBack} className={AUTH_LINK}>
          Volver
        </button>
      </AuthFooter>
    </AuthLayout>
  );
}

export default function LoginPage(): React.ReactElement {
  const [showPassword, setShowPassword] = useState(false);
  const [tempToken, setTempToken] = useState<string | null>(null);
  const notice = useUiStore((s) => s.loginNotice);
  const setLoginNotice = useUiStore((s) => s.setLoginNotice);
  const login = useLogin(setTempToken);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  function onSubmit(values: LoginFormValues): void {
    setLoginNotice(null);
    login.mutate(values);
  }

  if (tempToken !== null) {
    return <TwoFactorStep tempToken={tempToken} onBack={() => setTempToken(null)} />;
  }

  return (
    <AuthLayout title="Entra en tu cuenta" showPitch>
      {login.isError ? (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{login.error.message}</AlertDescription>
        </Alert>
      ) : (
        notice && (
          <Alert className="mb-5">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )
      )}

      <Form {...form}>
        <form
          noValidate
          className="flex flex-1 flex-col"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        >
          <div className="grid gap-5">
            <FormTextField
              control={form.control}
              name="email"
              label="Correo"
              type="email"
              placeholder="nombre@ejemplo.com"
              autoComplete="email"
              disabled={login.isPending}
            />
            <FormTextField
              control={form.control}
              name="password"
              label="Contraseña"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              disabled={login.isPending}
            />
          </div>
          <div className="mb-6 mt-1 flex items-center justify-between">
            <ShowPassword shown={showPassword} onChange={setShowPassword} />
            <Link to="/forgot-password" className={AUTH_LINK}>
              La he olvidado
            </Link>
          </div>
          <Button type="submit" size="lg" className="max-lg:mt-auto" isLoading={login.isPending}>
            Entrar
          </Button>
        </form>
      </Form>

      <AuthFooter>
        ¿Es tu primera vez?{' '}
        <Link to="/register" className={AUTH_LINK}>
          Crea una cuenta
        </Link>
      </AuthFooter>
    </AuthLayout>
  );
}
