import { apiClient } from '../lib/api';
import type { AppNotification, PaginatedResponse, UnreadCount } from '../types/api';

export async function getNotifications(params?: {
  unreadOnly?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<AppNotification>> {
  const response = await apiClient.get<PaginatedResponse<AppNotification>>('/notifications', {
    params,
  });
  return response.data;
}

export async function getUnreadCount(): Promise<UnreadCount> {
  const response = await apiClient.get<UnreadCount>('/notifications/unread-count');
  return response.data;
}

export async function markAsRead(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => apiClient.patch(`/notifications/${id}/read`)));
}

export async function markAllAsRead(): Promise<void> {
  await apiClient.patch('/notifications/read-all');
}

export async function deleteReadNotifications(): Promise<void> {
  await apiClient.delete('/notifications/read');
}
