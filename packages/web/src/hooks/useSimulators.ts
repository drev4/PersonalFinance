import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { deleteSimulation, getSavedSimulations, saveSimulation } from '../api/simulators.api';
import type { SavedSimulation } from '../types/api';

// ─── Query keys ───────────────────────────────────────────────────────────────

export const simulatorKeys = {
  all: ['simulators'] as const,
  saved: () => [...simulatorKeys.all, 'saved'] as const,
  savedByType: (type?: string) => [...simulatorKeys.saved(), type] as const,
};

// ─── Saved simulations ────────────────────────────────────────────────────────

export function useSavedSimulations(type?: string): UseQueryResult<SavedSimulation[]> {
  return useQuery({
    queryKey: simulatorKeys.savedByType(type),
    queryFn: () => getSavedSimulations(type),
    staleTime: 1000 * 60 * 2,
  });
}

export function useSaveSimulation(): UseMutationResult<
  SavedSimulation,
  Error,
  { type: string; name: string; inputs: unknown }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ type, name, inputs }) => saveSimulation(type, name, inputs),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: simulatorKeys.saved() });
    },
  });
}

export function useDeleteSimulation(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSimulation,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: simulatorKeys.saved() });
    },
  });
}
