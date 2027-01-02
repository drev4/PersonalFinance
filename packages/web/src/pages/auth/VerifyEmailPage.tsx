import { useQuery } from '@tanstack/react-query';
import type React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmail } from '../../api/auth.api';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { Button } from '../../components/ui/button';
import { useAuthStore } from '../../stores/authStore';

export default function VerifyEmailPage(): React.ReactElement {
  const [searchParams] = useSearchParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const token = searchParams.get('token');
  // A query, not a mutation: the link works once and this runs it once per token
  const { isSuccess, isError, error } = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => verifyEmail(token ?? '').then(() => true),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const [title, text] = !token
    ? ['Este enlace no sirve', 'Está incompleto. Ábrelo otra vez desde el correo que te enviamos.']
    : isSuccess
      ? ['Correo confirmado', 'Ya está todo listo.']
      : isError
        ? ['No se pudo confirmar tu correo', error.message]
        : ['Confirmando tu correo…', 'Será un momento.'];

  return (
    <AuthLayout title={title} intro={<p role="status">{text}</p>}>
      <Button asChild size="lg" variant={isSuccess ? 'default' : 'outline'}>
        <Link to={isAuthenticated ? '/dashboard' : '/login'}>
          {isAuthenticated ? 'Ir a Inicio' : 'Entrar'}
        </Link>
      </Button>
    </AuthLayout>
  );
}
