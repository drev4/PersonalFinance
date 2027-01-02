import { zodResolver } from '@hookform/resolvers/zod';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { AUTH_LINK, AuthFooter, AuthLayout } from '../../components/auth/AuthLayout';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Form } from '../../components/ui/form';
import { FormTextField } from '../../components/ui/form-text-field';
import { useForgotPassword } from '../../hooks/useAuth';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, 'El correo electrónico es requerido')
    .email('Ingresa un correo electrónico válido'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage(): React.ReactElement {
  const forgot = useForgotPassword();
  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  if (forgot.isSuccess) {
    return (
      <AuthLayout
        title="Mira tu correo"
        intro={
          <p role="status">
            Si hay una cuenta con ese correo, te llegará un enlace para cambiar la contraseña en
            unos minutos. Mira también en la carpeta de spam.
          </p>
        }
      >
        <Button asChild size="lg" variant="outline">
          <Link to="/login">Volver a entrar</Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Recupera tu contraseña"
      intro="Escribe tu correo y te enviaremos un enlace para poner una nueva."
    >
      {forgot.isError && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{forgot.error.message}</AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => void form.handleSubmit(({ email }) => forgot.mutate(email))(e)}
        >
          <FormTextField
            control={form.control}
            name="email"
            label="Correo"
            type="email"
            placeholder="nombre@ejemplo.com"
            autoComplete="email"
            disabled={forgot.isPending}
          />
          <Button type="submit" size="lg" isLoading={forgot.isPending}>
            Enviar enlace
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
