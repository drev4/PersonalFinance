import { Download, Lock, Plug, Repeat, Shield, Tags, User, Wallet } from 'lucide-react';
import type React from 'react';
import { useTranslation } from 'react-i18next';
import { updateMe, type UpdateProfileData } from '../../api/auth.api';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { TopBar } from '../../components/ui/TopBar';
import { useLogout } from '../../hooks/useAuth';
import { useCategories } from '../../hooks/useCategories';
import { useCategoryRules } from '../../hooks/useCategoryRules';
import { useIntegrations } from '../../hooks/useIntegrations';
import { useExportCsv } from '../../hooks/useReports';
import { getCurrencyName } from '../../lib/currencies';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore, type ThemePreference } from '../../stores/themeStore';

const LANGUAGES = [
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'English' },
];

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'system', label: 'Como el sistema' },
];

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export default function SettingsPage(): React.ReactElement {
  const { i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const setAuth = useAuthStore((s) => s.setAuth);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const logout = useLogout();
  const exportCsv = useExportCsv();
  const { data: categories } = useCategories();
  const { data: rules } = useCategoryRules();
  const { data: integrations } = useIntegrations();

  const active = categories?.filter((c) => c.isActive);
  const expenseCount = active?.filter((c) => c.type === 'expense').length ?? 0;
  const keywords = rules
    ?.filter((rule) => rule.isActive)
    .reduce((sum, rule) => sum + rule.keywords.length, 0);
  const binance = integrations?.find((i) => i.provider === 'binance');

  /** In the background: the choice already applies to this browser */
  function savePreferences(preferences: UpdateProfileData['preferences']): void {
    void updateMe({ preferences })
      .then((updated) => {
        if (accessToken) setAuth(updated, accessToken);
      })
      .catch(() => {});
  }

  function handleTheme(next: ThemePreference): void {
    setTheme(next);
    // The account only stores light or dark; "system" belongs to this browser
    if (next !== 'system') savePreferences({ theme: next });
  }

  function handleLanguage(id: string): void {
    void i18n.changeLanguage(id);
    // Otherwise the one in the account comes back with the next visit
    savePreferences({ locale: id });
  }

  return (
    <div className="animate-fade-in">
      <TopBar
        title="Ajustes"
        action={
          <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
            {logout.isPending ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </Button>
        }
      />

      <div className="grid items-start gap-3 px-4 pb-8 lg:grid-cols-2 lg:gap-5 lg:px-11 lg:pb-11">
        <div className="grid gap-3 lg:gap-5">
          <SectionCard title="Tu cuenta">
            <ListRow
              icon={User}
              name={user?.name || 'Tu nombre'}
              meta={user?.email}
              value="Editar"
              tone="action"
              to="/settings/profile"
            />
            <ListRow
              icon={Wallet}
              name="Moneda"
              meta={getCurrencyName(user?.baseCurrency ?? 'EUR')}
              value="Cambiar"
              tone="action"
              to="/settings/profile"
            />

            <div role="group" aria-label="Idioma" className="mt-3">
              <p className="mb-2.5 text-[15px] font-semibold">Idioma</p>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map(({ id, label }) => (
                  <Chip
                    key={id}
                    lang={id}
                    active={i18n.language.startsWith(id)}
                    onClick={() => handleLanguage(id)}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
            </div>

            <div role="group" aria-label="Apariencia" className="mt-5">
              <p className="mb-2.5 text-[15px] font-semibold">Apariencia</p>
              <div className="flex flex-wrap gap-2">
                {THEMES.map(({ id, label }) => (
                  <Chip key={id} active={theme === id} onClick={() => handleTheme(id)}>
                    {label}
                  </Chip>
                ))}
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Seguridad">
            <ListRow
              icon={Lock}
              name="Contraseña"
              value="Cambiar"
              tone="action"
              to="/settings/security"
            />
            <ListRow
              icon={Shield}
              name="Verificación en dos pasos"
              meta={
                user?.twoFactorEnabled ? 'Activada' : 'Desactivada. Protege tu cuenta con un código'
              }
              value={user?.twoFactorEnabled ? 'Gestionar' : 'Activar'}
              tone="action"
              to="/settings/security"
            />
          </SectionCard>
        </div>

        <div className="grid gap-3 lg:gap-5">
          <SectionCard title="Categorías">
            <ListRow
              icon={Tags}
              name="Tus categorías"
              meta={
                active && `${expenseCount} de gasto, ${active.length - expenseCount} de ingreso`
              }
              value="Organizar"
              tone="action"
              to="/settings/categories"
            />
            <ListRow
              icon={Repeat}
              name="Categorías automáticas"
              meta={
                keywords === undefined
                  ? undefined
                  : keywords === 0
                    ? 'Clasifica solos los comercios que se repiten'
                    : plural(
                        keywords,
                        'comercio se clasifica solo',
                        'comercios se clasifican solos',
                      )
              }
              value="Ver"
              tone="action"
              to="/settings/category-rules"
            />
          </SectionCard>

          <SectionCard title="Datos">
            <ListRow
              icon={Plug}
              name="Conexiones"
              meta={
                integrations &&
                (!binance?.connected
                  ? 'Binance, sin conectar'
                  : binance.lastSyncStatus === 'error'
                    ? 'Binance, no se pudo actualizar'
                    : 'Binance, conectado')
              }
              value="Gestionar"
              tone="action"
              to="/settings/integrations"
            />
            <ListRow
              icon={Download}
              name="Descargar movimientos"
              meta={
                exportCsv.isError ? 'No se pudo descargar. Inténtalo de nuevo' : 'Un archivo CSV'
              }
              value={exportCsv.isPending ? 'Descargando…' : 'Descargar'}
              tone="action"
              onClick={() => exportCsv.mutate({})}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
