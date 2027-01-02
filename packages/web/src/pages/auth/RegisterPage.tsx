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
import { useRegister } from '../../hooks/useAuth';
import { newPasswordSchema, PASSWORD_HINT } from '../../lib/passwordSchema';

const registerSchema = z
  .object({
    name: z
      .string()
      .min(1, 'El nombre es requerido')
      .min(2, 'El nombre debe tener al menos 2 caracteres'),
    email: z
      .string()
      .min(1, 'El correo electrónico es requerido')
      .email('Ingresa un correo electrónico válido'),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage(): React.ReactElement {
  const [showPasswords, setShowPasswords] = useState(false);
  // It also starts the session, and PublicRoute goes on to the first day
  const register = useRegister();

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });
  const passwordType = showPasswords ? 'text' : 'password';

  return (
    <AuthLayout title="Crea tu cuenta">
      {register.isError && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{register.error.message}</AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form
          noValidate
          onSubmit={(e) =>
            void form.handleSubmit(({ name, email, password }) =>
              register.mutate({ name, email, password }),
            )(e)
          }
        >
          <div className="grid gap-5">
            <FormTextField
              control={form.control}
              name="name"
              label="Nombre"
              autoComplete="name"
              disabled={register.isPending}
            />
            <FormTextField
              control={form.control}
              name="email"
              label="Correo"
              type="email"
              placeholder="nombre@ejemplo.com"
              autoComplete="email"
              disabled={register.isPending}
            />
            <FormTextField
              control={form.control}
              name="password"
              label="Contraseña"
              hint={PASSWORD_HINT}
              type={passwordType}
              autoComplete="new-password"
              disabled={register.isPending}
            />
            <FormTextField
              control={form.control}
              name="confirmPassword"
              label="Repite la contraseña"
              type={passwordType}
              autoComplete="new-password"
              disabled={register.isPending}
            />
          </div>
          <div className="mb-5 mt-1">
            <ShowPassword plural shown={showPasswords} onChange={setShowPasswords} />
          </div>
          <Button type="submit" size="lg" className="w-full" isLoading={register.isPending}>
            Crear cuenta
          </Button>
        </form>
      </Form>
      <AuthFooter>
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className={AUTH_LINK}>
          Entra
        </Link>
      </AuthFooter>
    </AuthLayout>
  );
}
