import { Bitcoin, ScrollText, Shapes, TrendingUp, type LucideIcon } from 'lucide-react';
import type { AssetType } from '../../types/api';

export const ASSET_TYPES: Record<AssetType, { label: string; group: string; icon: LucideIcon }> = {
  etf: { label: 'ETF', group: 'Fondos', icon: Shapes },
  crypto: { label: 'Cripto', group: 'Cripto', icon: Bitcoin },
  stock: { label: 'Acciones', group: 'Acciones', icon: TrendingUp },
  bond: { label: 'Bono', group: 'Bonos', icon: ScrollText },
};
