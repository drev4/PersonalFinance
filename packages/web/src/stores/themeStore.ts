import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** `system` follows the device and is only remembered on this browser. */
export type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeStore {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      theme: 'light',
      setTheme: (theme) => set({ theme }),
    }),
    { name: 'finanzas-theme' },
  ),
);
