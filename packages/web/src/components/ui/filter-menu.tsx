import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { cn } from '../../lib/utils';
import { Chip } from './chip';

export interface FilterOption {
  id: string;
  label: string;
  active: boolean;
}

export interface FilterGroup {
  /** Name of the filter, shown while nothing is chosen */
  name: string;
  options: FilterOption[];
  onToggle: (id: string) => void;
  /** Several options can be on at once, so choosing one does not close the menu */
  multiple?: boolean;
}

interface FilterMenuProps extends FilterGroup {
  /** What the chip says; by default, the name of the filter */
  label?: string;
  active: boolean;
  children?: React.ReactNode;
}

/** A chip that opens its options. `children` go under them, for a custom value. */
export function FilterMenu({
  name,
  label = name,
  active,
  options,
  onToggle,
  multiple = false,
  children,
}: FilterMenuProps): React.ReactElement {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <Chip
        active={active}
        aria-expanded={open}
        aria-label={label === name ? name : `${name}: ${label}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <span className="max-w-44 truncate leading-normal">{label}</span>
        <ChevronDown size={16} className="ml-1.5 shrink-0 opacity-70" aria-hidden="true" />
      </Chip>

      {open && (
        <>
          <div className="fixed inset-0 z-10" aria-hidden="true" onClick={() => setOpen(false)} />
          <div
            role="group"
            aria-label={name}
            className="absolute left-0 top-full z-20 mt-2 w-64 rounded-[14px] border border-line bg-surface p-2 shadow-lg lg:left-auto lg:right-0"
          >
            <div className="max-h-72 overflow-y-auto">
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={option.active}
                  onClick={() => {
                    onToggle(option.id);
                    if (!multiple) setOpen(false);
                  }}
                  className={cn(
                    'flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[15px] hover:bg-sunken',
                    'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-accent',
                    option.active && 'bg-accent-soft font-semibold text-accent',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {children && <div className="mt-2 border-t border-line p-2 pt-3">{children}</div>}
          </div>
        </>
      )}
    </div>
  );
}
