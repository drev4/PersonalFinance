import { CURRENCIES } from '@finanzas/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bitcoin, BarChart2, TrendingUp, Landmark, ArrowLeft } from 'lucide-react';
import * as React from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useAccounts } from '../../hooks/useAccounts';
import { useCurrencyConverter } from '../../hooks/useCurrency';
import {
  useCreateHolding,
  useDeleteHolding,
  useSearchTicker,
  useUpdateHolding,
} from '../../hooks/useHoldings';
import { getApiErrorMessage } from '../../lib/apiError';
import { getHoldingName } from '../../lib/portfolio';
import { cn } from '../../lib/utils';
import type { HoldingWithValue, AssetType } from '../../types/api';
import { DeleteAction } from '../plan/DeleteAction';
import { Button } from '../ui/button';
import { Combobox } from '../ui/combobox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select } from '../ui/select';
import { Skeleton } from '../ui/skeleton';
import { ASSET_TYPES } from './assetTypes';

// ─── Zod schema ───────────────────────────────────────────────────────────────

const holdingSchema = z.object({
  accountId: z.string().min(1, 'La cuenta es requerida'),
  currency: z.string().length(3, 'Selecciona una divisa válida'),
  quantity: z
    .string()
    .min(1, 'La cantidad es requerida')
    // The API only takes a decimal point
    .transform((val) => val.trim().replace(',', '.'))
    .refine((val) => {
      const n = Number(val);
      return /^\d+(\.\d+)?$/.test(val) && n > 0;
    }, 'La cantidad debe ser un número positivo'),
  averageBuyPrice: z
    .number({ error: 'El precio debe ser un número' })
    .positive('El precio debe ser mayor que 0'),
  currentPrice: z.preprocess(
    (val) =>
      val === '' || val === null || (typeof val === 'number' && isNaN(val))
        ? undefined
        : Number(val),
    z.number().min(0, 'El precio no puede ser negativo').optional(),
  ),
});

type HoldingFormValues = z.infer<typeof holdingSchema>;

// ─── Asset type selector ──────────────────────────────────────────────────────

interface AssetTypeOption {
  type: AssetType;
  label: string;
  description: string;
  icon: React.ReactNode;
}

const ASSET_TYPE_OPTIONS: AssetTypeOption[] = [
  {
    type: 'crypto',
    label: 'Criptomoneda',
    description: 'Bitcoin, Ethereum, etc.',
    icon: <Bitcoin className="h-6 w-6" aria-hidden="true" />,
  },
  {
    type: 'stock',
    label: 'Acción',
    description: 'Apple, Tesla, Inditex...',
    icon: <BarChart2 className="h-6 w-6" aria-hidden="true" />,
  },
  {
    type: 'etf',
    label: 'ETF',
    description: 'Vanguard, iShares...',
    icon: <TrendingUp className="h-6 w-6" aria-hidden="true" />,
  },
  {
    type: 'bond',
    label: 'Bono',
    description: 'Renta fija, deuda pública',
    icon: <Landmark className="h-6 w-6" aria-hidden="true" />,
  },
];

// ─── Ticker search step ───────────────────────────────────────────────────────

interface TickerStepProps {
  assetType: AssetType;
  selectedSymbol: string;
  selectedExchange: string | undefined;
  onSymbolSelect: (symbol: string, exchange?: string, name?: string) => void;
}

function TickerStep({
  assetType,
  selectedSymbol,
  selectedExchange,
  onSymbolSelect,
}: TickerStepProps): React.ReactElement {
  const [searchQuery, setSearchQuery] = React.useState('');
  const tickerType = assetType === 'crypto' ? 'crypto' : 'stock';

  const { data: tickerResults = [], isFetching } = useSearchTicker(searchQuery, tickerType);

  const options = tickerResults.map((r) => ({
    value: r.symbol,
    label: r.symbol,
    sublabel: r.exchange ? `${r.name} · ${r.exchange}` : r.name,
    exchange: r.exchange,
    name: r.name,
  }));

  function handleValueChange(value: string): void {
    const found = tickerResults.find((r) => r.symbol === value);
    onSymbolSelect(value, found?.exchange, found?.name);
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="ticker-search">
        Buscar {assetType === 'crypto' ? 'criptomoneda' : 'activo'}
      </Label>
      <Combobox
        value={selectedSymbol}
        onValueChange={handleValueChange}
        onSearch={setSearchQuery}
        options={options.map((o) => ({
          value: o.value,
          label: o.label,
          sublabel: o.sublabel,
        }))}
        isLoading={isFetching}
        placeholder={`Buscar por símbolo o nombre...`}
        emptyMessage="No se encontraron activos con ese término."
      />
      {selectedSymbol && (
        <p className="text-xs text-gray-500">
          Seleccionado: <strong>{selectedSymbol}</strong>
          {selectedExchange && ` — ${selectedExchange}`}
        </p>
      )}
    </div>
  );
}

// ─── Main dialog ──────────────────────────────────────────────────────────────

interface HoldingFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing?: HoldingWithValue | null;
}

export default function HoldingFormDialog({
  open,
  onOpenChange,
  editing,
}: HoldingFormDialogProps): React.ReactElement {
  const isEditing = Boolean(editing);

  // Step state — only used in create mode
  const [step, setStep] = React.useState<1 | 2>(1);
  const [selectedAssetType, setSelectedAssetType] = React.useState<AssetType>('crypto');
  const [selectedSymbol, setSelectedSymbol] = React.useState('');
  const [selectedExchange, setSelectedExchange] = React.useState<string | undefined>(undefined);

  const { data: accounts = [], isLoading: accountsLoading } = useAccounts();
  const createMutation = useCreateHolding();
  const updateMutation = useUpdateHolding();
  const deleteMutation = useDeleteHolding();
  const { convert, baseCurrency } = useCurrencyConverter();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof holdingSchema>, unknown, HoldingFormValues>({
    resolver: zodResolver(holdingSchema),
    defaultValues: {
      accountId: editing?.accountId ?? '',
      currency: editing?.currency ?? baseCurrency ?? 'EUR',
      quantity: editing?.quantity ?? '',
      averageBuyPrice: editing ? editing.averageBuyPrice / 100 : ('' as unknown as number),
      currentPrice: editing?.currentPrice ? editing.currentPrice / 100 : ('' as unknown as number),
    },
  });

  const watchedCurrency = useWatch({ control, name: 'currency' });
  const watchedBuyPrice = useWatch({ control, name: 'averageBuyPrice' });

  const showConversion =
    watchedCurrency &&
    watchedCurrency.toUpperCase() !== baseCurrency.toUpperCase() &&
    watchedBuyPrice > 0;

  const convertedBuyPrice = showConversion
    ? convert(watchedBuyPrice, watchedCurrency, baseCurrency)
    : null;

  // Reset form when dialog opens/closes or editing target changes
  React.useEffect(() => {
    if (open) {
      reset({
        accountId: editing?.accountId ?? '',
        currency: editing?.currency ?? baseCurrency ?? 'EUR',
        quantity: editing?.quantity ?? '',
        averageBuyPrice: editing ? editing.averageBuyPrice / 100 : ('' as unknown as number),
        currentPrice: editing?.currentPrice
          ? editing.currentPrice / 100
          : ('' as unknown as number),
      });
      setStep(1);
      setSelectedSymbol(editing?.symbol ?? '');
      setSelectedExchange(editing?.exchange ?? undefined);
      if (editing) setSelectedAssetType(editing.assetType);
    }
  }, [open, editing, reset, baseCurrency]);

  // Filter accounts to investment/crypto types for the select
  const investmentAccounts = accounts.filter(
    (a) => a.isActive && (a.type === 'crypto' || a.type === 'investment'),
  );

  function handleAssetTypeSelect(type: AssetType): void {
    setSelectedAssetType(type);
    setSelectedSymbol('');
    setSelectedExchange(undefined);
    setStep(2);
  }

  function handleSymbolSelect(symbol: string, exchange?: string): void {
    setSelectedSymbol(symbol);
    setSelectedExchange(exchange);
  }

  const close = (): void => onOpenChange(false);

  function onSubmit(values: HoldingFormValues): void {
    if (!isEditing && !selectedSymbol) return;

    const currentPriceCents =
      values.currentPrice !== undefined && !isNaN(values.currentPrice)
        ? Math.round(values.currentPrice * 100)
        : undefined;

    if (isEditing && editing) {
      updateMutation.mutate(
        {
          id: editing._id,
          data: {
            accountId: values.accountId,
            currency: values.currency,
            quantity: values.quantity,
            averageBuyPrice: Math.round(values.averageBuyPrice * 100),
            ...(currentPriceCents !== undefined ? { currentPrice: currentPriceCents } : {}),
          },
        },
        { onSuccess: close },
      );
    } else {
      createMutation.mutate(
        {
          accountId: values.accountId,
          assetType: selectedAssetType,
          symbol: selectedSymbol,
          ...(selectedExchange !== undefined ? { exchange: selectedExchange } : {}),
          currency: values.currency,
          quantity: values.quantity,
          averageBuyPrice: Math.round(values.averageBuyPrice * 100),
          ...(currentPriceCents !== undefined ? { currentPrice: currentPriceCents } : {}),
        },
        { onSuccess: close },
      );
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;
  const error = createMutation.error ?? updateMutation.error ?? deleteMutation.error;
  const submitError = error && getApiErrorMessage(error);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? `Editar ${editing ? getHoldingName(editing) : 'inversión'}`
              : 'Añadir inversión'}
          </DialogTitle>
        </DialogHeader>

        {/* ── CREATE MODE — Step 1: asset type ───────────────────────────── */}
        {!isEditing && step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">
              Selecciona el tipo de activo que quieres añadir:
            </p>
            <div className="grid grid-cols-2 gap-3">
              {ASSET_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => handleAssetTypeSelect(opt.type)}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-[14px] border p-4 text-center transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                    'border-line bg-surface text-ink hover:border-accent',
                  )}
                >
                  {opt.icon}
                  <span className="text-sm font-semibold">{opt.label}</span>
                  <span className="text-[13px] text-ink-2">{opt.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── CREATE MODE — Step 2: form ─────────────────────────────────── */}
        {!isEditing && step === 2 && (
          <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Back button */}
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Cambiar tipo de activo
            </button>

            {/* Ticker search */}
            <TickerStep
              assetType={selectedAssetType}
              selectedSymbol={selectedSymbol}
              selectedExchange={selectedExchange}
              onSymbolSelect={handleSymbolSelect}
            />

            {/* Quantity */}
            <div className="space-y-1.5">
              <Label htmlFor="quantity">Cantidad</Label>
              <Input
                id="quantity"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                {...register('quantity')}
                aria-invalid={Boolean(errors.quantity)}
              />
              {errors.quantity && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.quantity.message}
                </p>
              )}
            </div>

            {/* Currency */}
            <div className="space-y-1.5">
              <Label htmlFor="currency">Divisa</Label>
              <Controller
                control={control}
                name="currency"
                render={({ field }) => (
                  <Select id="currency" {...field}>
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                )}
              />
            </div>

            {/* Average buy price */}
            <div className="space-y-1.5">
              <Label htmlFor="averageBuyPrice">
                Precio medio de compra ({watchedCurrency || baseCurrency})
              </Label>
              <Input
                id="averageBuyPrice"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                {...register('averageBuyPrice', { valueAsNumber: true })}
                aria-invalid={Boolean(errors.averageBuyPrice)}
              />
              {showConversion && (
                <p className="text-xs text-gray-500">
                  {convertedBuyPrice !== null
                    ? `≈ ${convertedBuyPrice.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${baseCurrency} (tipo de cambio aproximado)`
                    : 'Calculando conversión...'}
                </p>
              )}
              {errors.averageBuyPrice && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.averageBuyPrice.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="currentPrice">
                Precio actual ({watchedCurrency || baseCurrency}){' '}
                <span className="text-xs font-normal text-gray-400">(Opcional)</span>
              </Label>
              <Input
                id="currentPrice"
                type="number"
                min="0"
                step="0.00000001"
                placeholder="0.00"
                {...register('currentPrice', { valueAsNumber: true })}
                aria-invalid={Boolean(errors.currentPrice)}
              />
              {errors.currentPrice && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.currentPrice.message}
                </p>
              )}
            </div>

            {/* Account */}
            <div className="space-y-1.5">
              <Label htmlFor="accountId">Cuenta</Label>
              {accountsLoading ? (
                <Skeleton className="h-10 w-full rounded-md" />
              ) : (
                <Controller
                  control={control}
                  name="accountId"
                  render={({ field }) => (
                    <Select id="accountId" {...field} aria-invalid={Boolean(errors.accountId)}>
                      <option value="">Selecciona una cuenta</option>
                      {investmentAccounts.map((acc) => (
                        <option key={acc._id} value={acc._id}>
                          {acc.name}
                        </option>
                      ))}
                    </Select>
                  )}
                />
              )}
              {errors.accountId && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.accountId.message}
                </p>
              )}
              {!accountsLoading && investmentAccounts.length === 0 && (
                <p className="text-xs text-amber-600">
                  No tienes cuentas de tipo Cripto o Inversión. Crea una primero.
                </p>
              )}
            </div>

            {submitError && (
              <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
                {submitError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending || !selectedSymbol}>
                {isPending ? 'Guardando...' : 'Añadir inversión'}
              </Button>
            </DialogFooter>
          </form>
        )}

        {/* ── EDIT MODE ──────────────────────────────────────────────────── */}
        {isEditing && editing && (
          <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Read-only info */}
            <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
              <p>
                <span className="font-medium">Símbolo:</span> {editing.symbol}
              </p>
              {editing.exchange && (
                <p>
                  <span className="font-medium">Mercado:</span> {editing.exchange}
                </p>
              )}
              <p>
                <span className="font-medium">Tipo:</span> {ASSET_TYPES[editing.assetType].label}
              </p>
            </div>

            {/* Quantity */}
            <div className="space-y-1.5">
              <Label htmlFor="quantity">Cantidad</Label>
              <Input
                id="quantity"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                {...register('quantity')}
                aria-invalid={Boolean(errors.quantity)}
              />
              {errors.quantity && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.quantity.message}
                </p>
              )}
            </div>

            {/* Currency */}
            <div className="space-y-1.5">
              <Label htmlFor="currency-edit">Divisa</Label>
              <Controller
                control={control}
                name="currency"
                render={({ field }) => (
                  <Select id="currency-edit" {...field}>
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                )}
              />
            </div>

            {/* Average buy price */}
            <div className="space-y-1.5">
              <Label htmlFor="averageBuyPrice">
                Precio medio de compra ({watchedCurrency || baseCurrency})
              </Label>
              <Input
                id="averageBuyPrice"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                {...register('averageBuyPrice', { valueAsNumber: true })}
                aria-invalid={Boolean(errors.averageBuyPrice)}
              />
              {showConversion && (
                <p className="text-xs text-gray-500">
                  {convertedBuyPrice !== null
                    ? `≈ ${convertedBuyPrice.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${baseCurrency} (tipo de cambio aproximado)`
                    : 'Calculando conversión...'}
                </p>
              )}
              {errors.averageBuyPrice && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.averageBuyPrice.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="currentPrice">
                Precio actual ({watchedCurrency || baseCurrency})
              </Label>
              <Input
                id="currentPrice"
                type="number"
                min="0"
                step="0.00000001"
                placeholder="0.00"
                {...register('currentPrice', { valueAsNumber: true })}
                aria-invalid={Boolean(errors.currentPrice)}
              />
              {errors.currentPrice && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.currentPrice.message}
                </p>
              )}
            </div>

            {/* Account */}
            <div className="space-y-1.5">
              <Label htmlFor="accountId">Cuenta</Label>
              {accountsLoading ? (
                <Skeleton className="h-10 w-full rounded-md" />
              ) : (
                <Controller
                  control={control}
                  name="accountId"
                  render={({ field }) => (
                    <Select id="accountId" {...field} aria-invalid={Boolean(errors.accountId)}>
                      <option value="">Selecciona una cuenta</option>
                      {investmentAccounts.map((acc) => (
                        <option key={acc._id} value={acc._id}>
                          {acc.name}
                        </option>
                      ))}
                    </Select>
                  )}
                />
              )}
              {errors.accountId && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.accountId.message}
                </p>
              )}
            </div>

            {submitError && (
              <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
                {submitError}
              </p>
            )}

            <DialogFooter>
              <DeleteAction
                what={getHoldingName(editing)}
                description="Dejará de contar en tu patrimonio. Esta acción no se puede deshacer."
                isPending={deleteMutation.isPending}
                onDelete={() => deleteMutation.mutate(editing._id, { onSuccess: close })}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Guardando...' : 'Guardar cambios'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
