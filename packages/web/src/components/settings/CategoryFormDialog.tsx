import { Tag } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import {
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
  type CategoryNode,
} from '../../hooks/useCategories';
import { getApiErrorMessage } from '../../lib/apiError';
import { getIcon, ICON_MAP, ICON_NAMES } from '../../lib/icons';
import { cn } from '../../lib/utils';
import type { Category } from '../../types/api';
import { DeleteAction } from '../plan/DeleteAction';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field } from '../ui/field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

const COLORS = [
  ['#4CAF50', 'Verde'],
  ['#2196F3', 'Azul'],
  ['#FF9800', 'Naranja'],
  ['#F44336', 'Rojo'],
  ['#9C27B0', 'Morado'],
  ['#E91E63', 'Rosa'],
  ['#FF5722', 'Teja'],
  ['#3F51B5', 'Índigo'],
  ['#00BCD4', 'Turquesa'],
  ['#607D8B', 'Gris azulado'],
  ['#795548', 'Marrón'],
  ['#9E9E9E', 'Gris'],
] as const;

const FOCUS =
  'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent';

interface CategoryFormDialogProps {
  /** Without it the dialog creates a new one */
  category?: Category;
  /** Of the new one */
  type: Category['type'];
  /** Where the new one goes */
  parentId?: string;
  tree: CategoryNode[];
  onClose: () => void;
}

export function CategoryFormDialog({
  category,
  type,
  parentId = '',
  tree,
  onClose,
}: CategoryFormDialogProps): React.ReactElement {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const [form, setForm] = useState({
    name: category?.name ?? '',
    type: category?.type ?? type,
    color: category?.color ?? COLORS[0][0],
    icon: category?.icon ?? 'ShoppingCart',
    parentId: category?.parentId ?? parentId,
  });
  const set = (data: Partial<typeof form>): void => setForm((f) => ({ ...f, ...data }));

  const Icon = getIcon(form.icon, Tag);
  const hasChildren = tree.some((c) => c._id === category?._id && c.children?.length);
  // One level only: a category with subcategories cannot hang from another one
  const parents = hasChildren
    ? []
    : tree.filter((c) => !c.parentId && c._id !== category?._id && c.type === form.type);
  const isPending = create.isPending || update.isPending;
  const error = create.error ?? update.error;
  const isCustomColor = !COLORS.some(([color]) => color === form.color);

  function submit(): void {
    const name = form.name.trim();
    if (!name || isPending) return;
    const data = { ...form, name, parentId: form.parentId || undefined };
    if (category) update.mutate({ id: category._id, data }, { onSuccess: onClose });
    else create.mutate(data, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {!category && (
            <div role="group" aria-label="Tipo" className="flex gap-2">
              <Chip
                active={form.type === 'expense'}
                onClick={() => set({ type: 'expense', parentId: '' })}
              >
                Gasto
              </Chip>
              <Chip
                active={form.type === 'income'}
                onClick={() => set({ type: 'income', parentId: '' })}
              >
                Ingreso
              </Chip>
            </div>
          )}

          <Field id="category-name" label="Nombre">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-sunken"
              >
                <Icon size={22} strokeWidth={1.75} style={{ color: form.color }} />
              </span>
              <Input
                id="category-name"
                placeholder="Mascotas, regalos…"
                autoFocus
                maxLength={100}
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </div>
          </Field>

          {parents.length > 0 && (
            <Field id="category-parent" label="Dentro de">
              <Select
                id="category-parent"
                value={form.parentId}
                onChange={(e) => set({ parentId: e.target.value })}
              >
                {/* The API can move it to another one but not take it out */}
                {!category?.parentId && <option value="">Ninguna</option>}
                {parents.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <div role="group" aria-label="Icono">
            <p className="mb-2 text-[15px] font-semibold">Icono</p>
            <div className="grid max-h-[152px] grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1 overflow-y-auto rounded-[14px] bg-sunken p-1.5">
              {ICON_NAMES.map((name) => {
                const Option = ICON_MAP[name] ?? Tag;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={name}
                    aria-pressed={form.icon === name}
                    onClick={() => set({ icon: name })}
                    className={cn(
                      'grid h-11 place-items-center rounded-[10px]',
                      FOCUS,
                      'focus-visible:-outline-offset-2',
                      form.icon === name ? 'bg-accent text-on-accent' : 'hover:bg-surface',
                    )}
                  >
                    <Option size={20} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-label="Color">
            <p className="mb-2 text-[15px] font-semibold">Color</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {COLORS.map(([color, name]) => (
                <button
                  key={color}
                  type="button"
                  aria-label={name}
                  aria-pressed={form.color === color}
                  onClick={() => set({ color })}
                  className={cn(
                    'h-9 w-9 rounded-full',
                    FOCUS,
                    form.color === color && 'ring-[3px] ring-ink ring-offset-2',
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
              <input
                type="color"
                aria-label="Otro color"
                value={form.color}
                onChange={(e) => set({ color: e.target.value })}
                className={cn(
                  'h-9 w-9 cursor-pointer rounded-full border-0 bg-transparent p-0',
                  FOCUS,
                  isCustomColor && 'ring-[3px] ring-ink ring-offset-2',
                )}
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {getApiErrorMessage(error)}
            </p>
          )}

          <div className="grid gap-1">
            <Button type="submit" size="lg" disabled={!form.name.trim()} isLoading={isPending}>
              Guardar
            </Button>
            {/* The ones every account starts with stay */}
            {category && !category.isDefault && (
              <DeleteAction
                what={`la categoría «${category.name}»`}
                description={
                  hasChildren
                    ? 'Sus subcategorías se quedan, como categorías sueltas.'
                    : 'Solo se puede si no tiene movimientos.'
                }
                isPending={remove.isPending}
                error={remove.error ? getApiErrorMessage(remove.error) : undefined}
                onDelete={() => remove.mutate(category._id, { onSuccess: onClose })}
              />
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
