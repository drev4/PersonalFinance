import { create } from 'zustand';

export type AddKind = 'expense' | 'income' | 'transfer';

interface UiStore {
  /** Shown on the login page, e.g. why the session has just ended. */
  loginNotice: string | null;
  setLoginNotice: (notice: string | null) => void;
  paletteOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
  /** Which kind of movement the "Añadir" dialog is adding; null while it is closed. */
  addKind: AddKind | null;
  openAdd: (kind?: AddKind) => void;
  closeAdd: () => void;
}

export const useUiStore = create<UiStore>()((set) => ({
  loginNotice: null,
  setLoginNotice: (loginNotice) => set({ loginNotice }),
  paletteOpen: false,
  openPalette: () => set({ paletteOpen: true }),
  closePalette: () => set({ paletteOpen: false }),
  togglePalette: () => set((state) => ({ paletteOpen: !state.paletteOpen })),
  addKind: null,
  openAdd: (addKind = 'expense') => set({ addKind }),
  closeAdd: () => set({ addKind: null }),
}));
