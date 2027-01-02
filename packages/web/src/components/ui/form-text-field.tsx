import type React from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from './form';
import { Input, type InputProps } from './input';

interface FormTextFieldProps<T extends FieldValues> extends Omit<InputProps, 'name'> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  /** Under the field, until there is an error */
  hint?: string;
}

/** A labelled text input of a react-hook-form form, with its error. */
export function FormTextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  ...input
}: FormTextFieldProps<T>): React.ReactElement {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormItem>
          <FormLabel className="text-[15px] font-semibold text-ink">{label}</FormLabel>
          <FormControl>
            <Input {...input} {...field} />
          </FormControl>
          {hint && !fieldState.error && (
            <FormDescription className="text-[13px]">{hint}</FormDescription>
          )}
          <FormMessage className="text-[13px]" />
        </FormItem>
      )}
    />
  );
}
