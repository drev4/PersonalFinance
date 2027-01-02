import {
  Banknote,
  Bitcoin,
  Building2,
  Car,
  CreditCard,
  FileText,
  GraduationCap,
  Home,
  Landmark,
  PiggyBank,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { AccountType, DebtType } from '../../types/api';

export const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  checking: Landmark,
  savings: PiggyBank,
  cash: Wallet,
  credit_card: CreditCard,
  real_estate: Home,
  vehicle: Car,
  loan: FileText,
  mortgage: Building2,
  crypto: Bitcoin,
  investment: TrendingUp,
  other: Banknote,
};

export const DEBT_ICONS: Record<DebtType, LucideIcon> = {
  credit_card: CreditCard,
  personal_loan: FileText,
  mortgage: Building2,
  student_loan: GraduationCap,
  car_loan: Car,
  other: FileText,
};
