import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, type ContactInput } from './api';

export const keys = {
  me: ['me'] as const,
  conversations: ['conversations'] as const,
  today: ['today'] as const,
  contacts: ['contacts'] as const,
  contact: (id: string) => ['contact', id] as const,
  organization: ['organization'] as const,
  payments: ['payments'] as const,
  aiSettings: ['ai-settings'] as const,
  providers: ['providers'] as const,
  knowledge: ['knowledge'] as const,
  whatsapp: ['whatsapp'] as const,
};

/** Après une action sur un client, toutes les vues qui le montrent se rafraîchissent. */
export function refreshContactViews(qc: QueryClient, id?: string) {
  void qc.invalidateQueries({ queryKey: keys.conversations });
  void qc.invalidateQueries({ queryKey: keys.today });
  void qc.invalidateQueries({ queryKey: keys.contacts });
  void qc.invalidateQueries({ queryKey: keys.payments });
  if (id) void qc.invalidateQueries({ queryKey: keys.contact(id) });
}

const LIVE = { refetchInterval: 10_000, refetchOnWindowFocus: true } as const;

export const useConversations = () => useQuery({ queryKey: keys.conversations, queryFn: api.conversations, ...LIVE });
export const useToday = () => useQuery({ queryKey: keys.today, queryFn: api.today, ...LIVE });
export const useContacts = () => useQuery({ queryKey: keys.contacts, queryFn: api.contacts });
export const useContact = (id: string | undefined) =>
  useQuery({ queryKey: keys.contact(id ?? ''), queryFn: () => api.contact(id!), enabled: !!id, ...LIVE });
export const useOrganization = () => useQuery({ queryKey: keys.organization, queryFn: api.organization });
export const usePayments = () => useQuery({ queryKey: keys.payments, queryFn: api.payments });

/** Mutation sur un client avec rafraîchissement et message de confirmation. */
export function useContactAction<A, R = unknown>(fn: (id: string, arg: A) => Promise<R>, success?: string | ((arg: A) => string)) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, arg }: { id: string; arg: A }) => fn(id, arg),
    onSuccess: (_d, { id, arg }) => {
      refreshContactViews(qc, id);
      if (success) toast(typeof success === 'function' ? success(arg) : success);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export const useUpdateContact = () => useContactAction((id, body: ContactInput) => api.updateContact(id, body), 'Fiche enregistrée');

export const useAiSettings = () => useQuery({ queryKey: keys.aiSettings, queryFn: api.aiSettings });
export const useProviders = () => useQuery({ queryKey: keys.providers, queryFn: api.providers, staleTime: Infinity });
export const useKnowledge = () => useQuery({ queryKey: keys.knowledge, queryFn: api.knowledge });

/** État WhatsApp : interrogé souvent pendant qu'on attend le scan du QR. */
export const useWhatsapp = (fast = false) => useQuery({ queryKey: keys.whatsapp, queryFn: api.whatsapp, refetchInterval: fast ? 2_000 : 30_000 });
