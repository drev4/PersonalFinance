import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { updateMe } from '../../api/auth.api';
import { UserAvatar, useDisplayName } from '../../components/layout/UserAvatar';
import { Button } from '../../components/ui/button';
import { CurrencySelect } from '../../components/ui/currency-select';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../../components/ui/form';
import { FormTextField } from '../../components/ui/form-text-field';
import { SectionCard } from '../../components/ui/section-card';
import { TopBar } from '../../components/ui/TopBar';
import { getApiErrorMessage } from '../../lib/apiError';
import { useAuthStore } from '../../stores/authStore';

const profileSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es requerido').max(100),
  baseCurrency: z.string().length(3),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function ProfilePage(): React.ReactElement {
  const user = useAuthStore((state) => state.user);
  const displayName = useDisplayName();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name ?? '', baseCurrency: user?.baseCurrency ?? 'EUR' },
  });

  async function onSubmit(values: ProfileFormValues): Promise<void> {
    setError(null);
    setSaved(false);
    try {
      const updated = await updateMe(values);
      const { accessToken, setAuth } = useAuthStore.getState();
      if (accessToken) setAuth(updated, accessToken);
      setSaved(true);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err));
    }
  }

  return (
    <div className="animate-fade-in">
      <TopBar title="Tu cuenta" back={{ to: '/settings', label: 'Ajustes' }} />
      <div className="max-w-2xl px-4 pb-10 lg:px-11">
        <SectionCard title="Tus datos">
          <div className="mb-6 flex items-center gap-3.5">
            <UserAvatar className="h-14 w-14 text-lg" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="text-[15px] font-semibold">{displayName}</p>
              <p className="text-[13px] text-ink-2">
                {user?.email}. El correo no se puede cambiar.
              </p>
            </div>
          </div>

          <Form {...form}>
            <form
              noValidate
              className="grid gap-5"
              onChange={() => setSaved(false)}
              onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
            >
              <FormTextField
                control={form.control}
                name="name"
                label="Nombre"
                autoComplete="name"
              />
              <FormField
                control={form.control}
                name="baseCurrency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[15px] font-semibold text-ink">Moneda</FormLabel>
                    <FormControl>
                      <CurrencySelect {...field} />
                    </FormControl>
                    <FormDescription className="text-[13px]">
                      Los totales se muestran en esta moneda. Cada cuenta conserva la suya.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex flex-wrap items-center gap-4">
                <Button type="submit" isLoading={form.formState.isSubmitting}>
                  Guardar
                </Button>
                {saved && (
                  <p role="status" className="text-[15px] font-semibold text-accent">
                    Guardado
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-[15px] font-semibold text-danger">
                    {error}
                  </p>
                )}
              </div>
            </form>
          </Form>
        </SectionCard>
      </div>
    </div>
  );
}
