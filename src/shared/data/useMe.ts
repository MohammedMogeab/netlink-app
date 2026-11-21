import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, toDeviceSession, toNotification, toTransaction, toUser } from '../api';
import type { CreateTicketRequest, UpdateProfileRequest } from '../api';
import { useSession } from '../store/session';
import { keys } from './keys';

export function useProfile() {
  return useQuery({
    queryKey: keys.me.profile,
    queryFn: () => api.me.profile(),
    select: toUser,
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  const signIn = useSession((s) => s.signIn);

  return useMutation({
    mutationFn: (body: UpdateProfileRequest) => api.me.update(body),
    onSuccess: (dto) => {
      const user = toUser(dto);
      signIn(user);
      client.setQueryData(keys.me.profile, dto);
    },
  });
}

/**
 * Set or clear the profile photo.
 *
 * Both share the success path with useUpdateProfile: the server answers with
 * the whole profile, so the session and the cache are refreshed from that one
 * answer rather than each guessing what changed.
 */
export function useSetPhoto() {
  const client = useQueryClient();
  const signIn = useSession((s) => s.signIn);

  return useMutation({
    mutationFn: (base64: string) => api.me.setPhoto(base64),
    onSuccess: (dto) => {
      signIn(toUser(dto));
      client.setQueryData(keys.me.profile, dto);
    },
  });
}

export function useRemovePhoto() {
  const client = useQueryClient();
  const signIn = useSession((s) => s.signIn);

  return useMutation({
    mutationFn: () => api.me.removePhoto(),
    onSuccess: (dto) => {
      signIn(toUser(dto));
      client.setQueryData(keys.me.profile, dto);
    },
  });
}

export function useTransactions(type?: string) {
  return useQuery({
    queryKey: keys.me.transactions(type),
    queryFn: () => api.me.transactions({ type }),
    select: (page) => page.items.map(toTransaction),
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: keys.me.transaction(id),
    queryFn: () => api.me.transaction(id),
    select: toTransaction,
    enabled: Boolean(id),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: keys.me.notifications,
    queryFn: () => api.me.notifications(),
    select: (page) => page.items.map(toNotification),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: keys.me.unreadCount,
    queryFn: () => api.me.unreadCount(),
    select: (result) => result.count,
    // Drives the tab-bar dot, so it should be reasonably live.
    refetchInterval: 120_000,
  });
}

export function useMarkNotificationRead() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.me.markNotificationRead(id),
    // Optimistic: the row must grey out the instant it is tapped. On failure
    // the invalidate in onSettled puts the truth back.
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: keys.me.notifications });
      const previous = client.getQueryData(keys.me.notifications);
      client.setQueryData(keys.me.notifications, (old: unknown) => {
        const page = old as { items: { id: string; read: boolean }[] } | undefined;
        if (!page) return old;
        return { ...page, items: page.items.map((n) => (n.id === id ? { ...n, read: true } : n)) };
      });
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) client.setQueryData(keys.me.notifications, context.previous);
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: keys.me.notifications });
      client.invalidateQueries({ queryKey: keys.me.unreadCount });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => api.me.markAllNotificationsRead(),
    onSettled: () => client.invalidateQueries({ queryKey: keys.me.all }),
  });
}

export function useDevices() {
  return useQuery({
    queryKey: keys.me.devices,
    queryFn: () => api.me.devices(),
    select: (rows) => rows.map(toDeviceSession),
  });
}

export function useSignOutDevice() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.me.signOutDevice(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.me.devices }),
  });
}

export function useRequestDeletion() {
  return useMutation({ mutationFn: (reason?: string) => api.me.requestDeletion(reason) });
}

/* ------------------------------------------------------------------ */
/* Support                                                             */
/* ------------------------------------------------------------------ */

export function useFaqs() {
  return useQuery({
    queryKey: keys.support.faqs,
    queryFn: () => api.support.faqs(),
    staleTime: 60 * 60_000,
  });
}

export function useCreateTicket() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateTicketRequest) => api.support.createTicket(body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.support.tickets }),
  });
}

export function useAppConfig() {
  return useQuery({
    queryKey: keys.config,
    queryFn: () => api.meta.config(),
    staleTime: 30 * 60_000,
  });
}
