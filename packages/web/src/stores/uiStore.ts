import { create } from 'zustand';

interface UiStore {
  /** Shown on the login page, e.g. why the session has just ended. */
  loginNotice: string | null;
  setLoginNotice: (notice: string | null) => void;
  paletteOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
}

export const useUiStore = create<UiStore>()((set) => ({
  loginNotice: null,
  setLoginNotice: (loginNotice) => set({ loginNotice }),
  paletteOpen: false,
  openPalette: () => set({ paletteOpen: true }),
  closePalette: () => set({ paletteOpen: false }),
  togglePalette: () => set((state) => ({ paletteOpen: !state.paletteOpen })),
}));
