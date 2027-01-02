import {
  ArrowLeftRight,
  Baby,
  BookOpen,
  Briefcase,
  Building,
  Bus,
  Car,
  Code,
  Coffee,
  CreditCard,
  DollarSign,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  Globe,
  GraduationCap,
  Heart,
  Home,
  MoreHorizontal,
  Music,
  PiggyBank,
  Plane,
  Plus,
  Receipt,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Star,
  Stethoscope,
  Tag,
  Tags,
  TrendingUp,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Category, Transaction } from '../types/api';

/** Categories and goals store the name of their icon; these are the ones on offer. */
export const ICON_MAP: Record<string, LucideIcon> = {
  ShoppingCart,
  Car,
  Home,
  Heart,
  Gamepad2,
  Shirt,
  UtensilsCrossed,
  BookOpen,
  Plane,
  Smartphone,
  MoreHorizontal,
  Briefcase,
  Code,
  TrendingUp,
  Building,
  Wallet,
  Coffee,
  Music,
  Gift,
  Zap,
  Globe,
  Baby,
  Dumbbell,
  Stethoscope,
  GraduationCap,
  ShoppingBag,
  Fuel,
  PiggyBank,
  Utensils,
  Wrench,
  Bus,
  DollarSign,
  CreditCard,
  Receipt,
  Plus,
  Tag,
  Star,
};

export const ICON_NAMES = Object.keys(ICON_MAP);

export function getIcon(name: string | undefined, fallback: LucideIcon): LucideIcon {
  return ICON_MAP[name ?? ''] ?? fallback;
}

/** The icon of its category, or one that says it is a transfer or still has none. */
export function getTransactionIcon(tx: Transaction, categories: Category[]): LucideIcon {
  if (tx.transferToAccountId || tx.type === 'transfer') return ArrowLeftRight;
  const fallback = tx.type !== 'adjustment' && !tx.categoryId ? Tags : Receipt;
  return getIcon(categories.find((c) => c._id === tx.categoryId)?.icon, fallback);
}
