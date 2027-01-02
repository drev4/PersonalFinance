import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { changePassword, disable2FA, setup2FA, verify2FA } from '../../api/auth.api';
import { Button } from '../../components/ui/button';
import { Form } from '../../components/ui/form';
import { FormTextField } from '../../components/ui/form-text-field';
import { Input } from '../../components/ui/input';
import { SectionCard } from '../../components/ui/section-card';
import { ShowPassword } from '../../components/ui/show-password';
import { TopBar } from '../../components/ui/TopBar';
import { getApiErrorMessage } from '../../lib/apiError';
import { newPasswordSchema, PASSWORD_HINT } from '../../lib/passwordSchema';
import { useAuthStore } from '../../stores/authStore';
import { useUiStore } from '../../stores/uiStore';

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'La contraseña actual es requerida'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirma la nueva contraseña'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

function ErrorText({ error }: { error: unknown }): React.ReactElement | null {
  return error ? (
    <p role="alert" className="text-[15px] font-semibold text-danger">
      {getApiErrorMessage(error)}
    </p>
  ) : null;
}

function PasswordCard(): React.ReactElement {
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const queryClient = useQueryClient();
  const setLoginNotice = useUiStore((state) => state.setLoginNotice);
  const [showPasswords, setShowPasswords] = useState(false);

  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }: PasswordFormValues) =>
      changePassword(currentPassword, newPassword),
    onSuccess: () => {
      // The server has just revoked every session, this one included.
      // ProtectedRoute takes it from here.
      setLoginNotice('Contraseña cambiada. Entra con la nueva.');
      clearAuth();
      queryClient.clear();
    },
  });
  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const type = showPasswords ? 'text' : 'password';

  return (
    <SectionCard title="Contraseña">
      <p className="mb-5 text-[15px] text-ink-2">
        Al cambiarla se cerrará la sesión en todos tus dispositivos, también en este.
      </p>
      <Form {...form}>
        <form
          noValidate
          onSubmit={(e) => void form.handleSubmit((values) => change.mutate(values))(e)}
        >
          <div className="grid gap-5">
            <FormTextField
              control={form.control}
              name="currentPassword"
              label="Contraseña actual"
              type={type}
              autoComplete="current-password"
            />
            <FormTextField
              control={form.control}
              name="newPassword"
              label="Contraseña nueva"
              hint={PASSWORD_HINT}
              type={type}
              autoComplete="new-password"
            />
            <FormTextField
              control={form.control}
              name="confirmPassword"
              label="Repite la contraseña nueva"
              type={type}
              autoComplete="new-password"
            />
          </div>
          <div className="mb-4 mt-1">
            <ShowPassword plural shown={showPasswords} onChange={setShowPasswords} />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" isLoading={change.isPending}>
              Cambiar contraseña
            </Button>
            <ErrorText error={change.error} />
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}

function setTwoFactorEnabled(twoFactorEnabled: boolean): void {
  const { user, accessToken, setAuth } = useAuthStore.getState();
  if (user && accessToken) setAuth({ ...user, twoFactorEnabled }, accessToken);
}

function TwoFactorCard(): React.ReactElement {
  const isEnabled = useAuthStore((state) => state.user?.twoFactorEnabled ?? false);
  const [isDisabling, setIsDisabling] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  const setup = useMutation({ mutationFn: setup2FA });
  const verify = useMutation({
    mutationFn: verify2FA,
    onSuccess: () => {
      setTwoFactorEnabled(true);
      cancel();
    },
  });
  const disable = useMutation({
    mutationFn: disable2FA,
    onSuccess: () => {
      setTwoFactorEnabled(false);
      cancel();
    },
  });

  function cancel(): void {
    setup.reset();
    verify.reset();
    disable.reset();
    setIsDisabling(false);
    setCode('');
    setPassword('');
  }

  return (
    <SectionCard title="Verificación en dos pasos">
      {setup.data ? (
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6 && !verify.isPending) verify.mutate(code);
          }}
        >
          <p className="text-[15px]">
            Escanea este código con tu app de autenticación, como Google Authenticator o Authy.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {/* Always dark on white: many cameras do not read it the other way round */}
            <div className="rounded-[14px] bg-white p-4">
              <QRCodeSVG value={setup.data.otpauthUri} size={168} />
            </div>
            <div className="min-w-0 flex-1 basis-48 text-[15px]">
              <p className="mb-1 text-ink-2">O escribe esta clave en la app:</p>
              <code className="break-all font-mono text-[15px]">{setup.data.secret}</code>
            </div>
          </div>
          <div>
            <label htmlFor="totp" className="mb-1.5 block text-[15px] font-semibold">
              Código de 6 dígitos que muestra la app
            </label>
            <Input
              id="totp"
              inputMode="numeric"
              placeholder="000000"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="w-48 text-xl tabular-nums tracking-[0.3em]"
              autoComplete="one-time-code"
            />
          </div>
          <ErrorText error={verify.error} />
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" disabled={code.length !== 6} isLoading={verify.isPending}>
              Activar
            </Button>
            <Button type="button" variant="outline" onClick={cancel}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : isDisabling ? (
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (password && !disable.isPending) disable.mutate(password);
          }}
        >
          <div>
            <label htmlFor="disable-password" className="mb-1.5 block text-[15px] font-semibold">
              Escribe tu contraseña para desactivarla
            </label>
            <Input
              id="disable-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <ErrorText error={disable.error} />
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="submit"
              variant="destructive"
              disabled={!password}
              isLoading={disable.isPending}
            >
              Desactivar
            </Button>
            <Button type="button" variant="outline" onClick={cancel}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="grid justify-items-start gap-4">
          <p className="text-[15px] text-ink-2">
            {isEnabled
              ? 'Activada. Al entrar te pedimos también el código de tu app de autenticación.'
              : 'Desactivada. Al entrar te pediremos, además de la contraseña, un código de tu móvil.'}
          </p>
          {isEnabled ? (
            <Button variant="outline" onClick={() => setIsDisabling(true)}>
              Desactivar
            </Button>
          ) : (
            <Button isLoading={setup.isPending} onClick={() => setup.mutate()}>
              Activar
            </Button>
          )}
          <ErrorText error={setup.error} />
        </div>
      )}
    </SectionCard>
  );
}

export default function SecurityPage(): React.ReactElement {
  return (
    <div className="animate-fade-in">
      <TopBar title="Seguridad" back={{ to: '/settings', label: 'Ajustes' }} />
      <div className="grid items-start gap-3 px-4 pb-10 lg:grid-cols-2 lg:gap-5 lg:px-11">
        <PasswordCard />
        <TwoFactorCard />
      </div>
    </div>
  );
}
