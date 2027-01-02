import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteReadNotifications,
} from '../api/notifications.api';
import type { AppNotification, PaginatedResponse, UnreadCount } from '../types/api';

export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (params?: { unreadOnly?: boolean; page?: number }) =>
    [...notificationKeys.lists(), params] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
};

export function useNotifications(params?: {
  unreadOnly?: boolean;
  page?: number;
}): UseQueryResult<PaginatedResponse<AppNotification>> {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => getNotifications({ ...params, limit: 10 }),
    // Always fresh when opened: the counter, which refreshes by itself, may be ahead
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
}

export function useUnreadCount(): UseQueryResult<UnreadCount> {
  return useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: getUnreadCount,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function useMarkAsRead(): UseMutationResult<void, Error, string[]> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAsRead,
    // Returned so that it stays pending until the list is up to date
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllAsRead(): UseMutationResult<void, Error, void> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAllAsRead,
    // Returned so that it stays pending until the list is up to date
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useDeleteReadNotifications(): UseMutationResult<void, Error, void> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteReadNotifications,
    // Returned so that it stays pending until the list is up to date
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
