import { X } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import type { CategoryRule } from '../../api/categoryRules.api';
import {
  useCreateCategoryRule,
  useDeleteCategoryRule,
  useUpdateCategoryRule,
} from '../../hooks/useCategoryRules';
import { getApiErrorMessage } from '../../lib/apiError';
import type { Category } from '../../types/api';
import { DeleteAction } from '../plan/DeleteAction';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field } from '../ui/field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface KeywordsInputProps {
  id: string;
  keywords: string[];
  onChange: (keywords: string[]) => void;
}

/** Words that are added with Enter, with a comma or on the way to another field. */
function KeywordsInput({ id, keywords, onChange }: KeywordsInputProps): React.ReactElement {
  const [text, setText] = useState('');

  function add(): void {
    const keyword = text.trim().toLowerCase();
    if (keyword && !keywords.includes(keyword)) onChange([...keywords, keyword]);
    setText('');
  }

  return (
    <div className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-[10px] border border-field-line bg-surface px-2 py-1.5 focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2">
      {keywords.map((keyword) => (
        <span
          key={keyword}
          className="inline-flex max-w-full items-center rounded-pill bg-accent-soft pl-3 text-[15px] font-semibold text-accent"
        >
          <span className="truncate">{keyword}</span>
          <button
            type="button"
            onClick={() => onChange(keywords.filter((k) => k !== keyword))}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent"
            aria-label={`Quitar ${keyword}`}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === ',' || (e.key === 'Enter' && text.trim())) {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && text === '' && keywords.length > 0) {
            onChange(keywords.slice(0, -1));
          }
        }}
        onBlur={add}
        placeholder={keywords.length === 0 ? 'mercadona, lidl…' : ''}
        className="h-9 min-w-24 flex-1 bg-transparent px-1.5 text-[15px] outline-none placeholder:text-ink-2"
      />
    </div>
  );
}

interface RuleFormDialogProps {
  /** Without it the dialog creates a new one */
  rule?: CategoryRule;
  categories: Category[];
  onClose: () => void;
}

export function RuleFormDialog({
  rule,
  categories,
  onClose,
}: RuleFormDialogProps): React.ReactElement {
  const create = useCreateCategoryRule();
  const update = useUpdateCategoryRule();
  const remove = useDeleteCategoryRule();
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '');
  const [keywords, setKeywords] = useState(rule?.keywords ?? []);
  const [priority, setPriority] = useState(String(rule?.priority ?? 0));

  const isValid = categoryId !== '' && keywords.length > 0;
  const isPending = create.isPending || update.isPending;
  const error = create.error ?? update.error;

  function submit(): void {
    if (!isValid || isPending) return;
    const data = { categoryId, keywords, priority: Number(priority) || 0 };
    if (rule) update.mutate({ id: rule._id, data }, { onSuccess: onClose });
    else create.mutate(data, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{rule ? 'Editar regla' : 'Nueva regla'}</DialogTitle>
          <DialogDescription>
            Los movimientos nuevos que lleven alguna de estas palabras se clasifican solos.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field
            id="rule-keywords"
            label="Si el movimiento dice"
            hint="Pulsa Intro o una coma después de cada palabra."
          >
            <KeywordsInput id="rule-keywords" keywords={keywords} onChange={setKeywords} />
          </Field>
          <Field id="rule-category" label="Ponle la categoría">
            <Select
              id="rule-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Elige una</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="rule-priority"
            label="Prioridad"
            hint="Si coinciden varias reglas, gana la del número más alto."
          >
            <Input
              id="rule-priority"
              inputMode="numeric"
              value={priority}
              onChange={(e) => setPriority(e.target.value.replace(/\D/g, '').slice(0, 3))}
              className="w-24"
            />
          </Field>

          {error && (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {getApiErrorMessage(error)}
            </p>
          )}

          <div className="grid gap-1">
            <Button type="submit" size="lg" disabled={!isValid} isLoading={isPending}>
              Guardar
            </Button>
            {rule && (
              <DeleteAction
                what="esta regla"
                description="Los movimientos que ya clasificó se quedan como están."
                isPending={remove.isPending}
                error={remove.error ? getApiErrorMessage(remove.error) : undefined}
                onDelete={() => remove.mutate(rule._id, { onSuccess: onClose })}
              />
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
