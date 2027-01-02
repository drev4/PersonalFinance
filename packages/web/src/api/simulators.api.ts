import { apiClient } from '../lib/api';
import type { SavedSimulation } from '../types/api';

export async function getSavedSimulations(type?: string): Promise<SavedSimulation[]> {
  const params = type ? { type } : undefined;
  const response = await apiClient.get<{ data: SavedSimulation[] }>('/simulations', {
    params,
  });
  return response.data.data;
}

export async function saveSimulation(
  type: string,
  name: string,
  inputs: unknown,
): Promise<SavedSimulation> {
  const response = await apiClient.post<{ data: SavedSimulation }>('/simulations', {
    type,
    name,
    inputs,
  });
  return response.data.data;
}

export async function deleteSimulation(id: string): Promise<void> {
  await apiClient.delete(`/simulations/${id}`);
}

export async function downloadSimulationPdf(id: string): Promise<Blob> {
  const response = await apiClient.get<Blob>(`/simulations/${id}/pdf`, {
    responseType: 'blob',
  });
  return response.data;
}
