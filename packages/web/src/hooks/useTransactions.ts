import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  InfiniteData,
  UseInfiniteQueryResult,
  UseQueryResult,
  UseMutationResult,
} from '@tanstack/react-query';
import {
  getTransactions,
  createTransaction,
  createTransfer,
  importTransactions,
  updateTransaction,
  deleteTransaction,
  getSpendingByCategory,
  getCashflow,
  getTransactionTags,
} from '../api/transactions.api';
import type {
  Transaction,
  PaginatedResponse,
  TransactionFilters,
  CreateTransactionDTO,
  UpdateTransactionDTO,
  CreateTransferDTO,
  ImportedTransactionDTO,
  CategorySpending,
  CashflowData,
} from '../types/api';
import { accountKeys } from './useAccounts';
import { budgetKeys } from './useBudgets';
import { dashboardKeys } from './useDashboard';
import { holdingKeys } from './useHoldings';

const STALE_TIME = 1000 * 60 * 5;

export const transactionKeys = {
  all: ['transactions'] as const,
  lists: () => [...transactionKeys.all, 'list'] as const,
  list: (filters: TransactionFilters) => [...transactionKeys.lists(), filters] as const,
  tags: () => [...transactionKeys.all, 'tags'] as const,
  spendingByCategory: (from: string, to: string) =>
    [...transactionKeys.all, 'spending', from, to] as const,
  cashflow: (months: number) => [...transactionKeys.all, 'cashflow', months] as const,
};

export function useTransactions(
  filters: TransactionFilters,
): UseQueryResult<PaginatedResponse<Transaction>> {
  return useQuery({
    queryKey: transactionKeys.list(filters),
    queryFn: () => getTransactions(filters),
    staleTime: STALE_TIME,
  });
}

/** The list one page after another, for "show more". */
export function useTransactionPages(
  filters: Omit<TransactionFilters, 'page'>,
): UseInfiniteQueryResult<InfiniteData<PaginatedResponse<Transaction>>> {
  return useInfiniteQuery({
    queryKey: [...transactionKeys.lists(), 'pages', filters],
    queryFn: ({ pageParam }) => getTransactions({ ...filters, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) => (meta.page < meta.totalPages ? meta.page + 1 : undefined),
    staleTime: STALE_TIME,
  });
}

export function useCreateTransaction(): UseMutationResult<
  Transaction,
  Error,
  CreateTransactionDTO
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTransaction,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: transactionKeys.all });
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: holdingKeys.all });
      void queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useImportTransactions(): UseMutationResult<
  { created: number; duplicates: number },
  Error,
  ImportedTransactionDTO[]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importTransactions,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: transactionKeys.all });
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: holdingKeys.all });
      void queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useCreateTransfer(): UseMutationResult<
  { from: Transaction; to: Transaction },
  Error,
  CreateTransferDTO
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTransfer,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: transactionKeys.all });
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: holdingKeys.all });
      void queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useUpdateTransaction(): UseMutationResult<
  Transaction,
  Error,
  { id: string; data: UpdateTransactionDTO }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => updateTransaction(id, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: transactionKeys.all });
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: holdingKeys.all });
      void queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useDeleteTransaction(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteTransaction,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: transactionKeys.all });
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: holdingKeys.all });
      void queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useSpendingByCategory(
  from: string,
  to: string,
): UseQueryResult<CategorySpending[]> {
  return useQuery({
    queryKey: transactionKeys.spendingByCategory(from, to),
    queryFn: () => getSpendingByCategory(from, to),
    staleTime: STALE_TIME,
    enabled: Boolean(from) && Boolean(to),
  });
}

export function useTransactionTags(): UseQueryResult<string[]> {
  return useQuery({
    queryKey: transactionKeys.tags(),
    queryFn: getTransactionTags,
    staleTime: 1000 * 60 * 10,
  });
}

export function useCashflow(months: number): UseQueryResult<CashflowData[]> {
  return useQuery({
    queryKey: transactionKeys.cashflow(months),
    queryFn: () => getCashflow(months),
    staleTime: STALE_TIME,
  });
}
