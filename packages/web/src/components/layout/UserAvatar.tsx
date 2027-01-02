import type React from 'react';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../stores/authStore';

export function useDisplayName(): string {
  const user = useAuthStore((state) => state.user);
  return user?.name || user?.email || 'Usuario';
}

export function UserAvatar({ className }: { className?: string }): React.ReactElement {
  const initials = useDisplayName()
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-ink font-semibold text-ground',
        className,
      )}
    >
      {initials}
    </span>
  );
}
