import type {
  AiSettingsInput,
  AiSettingsView,
  AssistantReply,
  CatalogEntry,
  ContactView,
  KnowledgeSourceView,
  MessageView,
  OrganizationView,
  OrgSettings,
  PaymentView,
  ProviderPreset,
  SessionInfo,
  WhatsAppStatus,
  DriverName,
  AdminOrganization,
} from '@kola/api/types';
import type { OwnerAnswer, PaymentMethod, WeeklyReport } from '@kola/core';

export type {
  AiSettingsInput,
  AiSettingsView,
  AssistantReply,
  CatalogEntry,
  ContactView,
  KnowledgeSourceView,
  MessageView,
  OrganizationView,
  OrgSettings,
  PaymentView,
  ProviderPreset,
  SessionInfo,
  WhatsAppStatus,
  DriverName,
  AdminOrganization,
  OwnerAnswer,
  WeeklyReport,
};

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Aperçu sans serveur (build `pnpm build:demo`) : les mêmes routes, tenues en mémoire dans le navigateur. */
const demo =
  import.meta.env.VITE_DEMO === '1' ? import('@kola/api/demo').then((m) => ({ backend: m.createDemoBackend(), DemoError: m.DemoError })) : null;

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  if (demo) {
    const { backend, DemoError } = await demo;
    await new Promise((r) => setTimeout(r, url.includes('/chat') || url.includes('/owner') ? 700 : 60));
    try {
      return (await backend.handle(method, url, body)) as T;
    } catch (e) {
      if (e instanceof DemoError) throw new ApiError(e.status, 'demo', e.message);
      throw e;
    }
  }
  const form = body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined || form ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data.message ?? 'Une erreur est survenue');
  return data as T;
}

const get = <T>(url: string) => request<T>('GET', url);
const post = <T>(url: string, body: unknown = {}) => request<T>('POST', url, body);

export interface ContactInput {
  name?: string;
  phone?: string;
  company?: string;
  notes?: string;
  stage?: ContactView['stage'];
  quoteAmount?: number | null;
  promiseDate?: string | null;
  contractEnd?: string | null;
}

interface SendResult {
  message: MessageView;
  contact: ContactView;
}

/** Toutes les routes de l'API, typées. */
export const api = {
  me: () => get<SessionInfo>('/api/auth/me'),
  login: (body: { email: string; password: string }) => post<SessionInfo>('/api/auth/login', body),
  signup: (body: { email: string; password: string; name: string; organizationName: string }) => post<SessionInfo>('/api/auth/signup', body),
  logout: () => post<void>('/api/auth/logout'),

  conversations: () => get<ContactView[]>('/api/conversations'),
  today: () => get<ContactView[]>('/api/today'),
  contacts: () => get<ContactView[]>('/api/contacts'),
  contact: (id: string) => get<{ contact: ContactView; messages: MessageView[] }>(`/api/contacts/${id}`),
  createContact: (body: ContactInput & { phone: string }) => post<ContactView>('/api/contacts', body),
  updateContact: (id: string, body: ContactInput) => request<ContactView>('PATCH', `/api/contacts/${id}`, body),
  send: (id: string, body: string) => post<SendResult>(`/api/contacts/${id}/messages`, { body }),
  followUp: (id: string, body?: string) => post<SendResult>(`/api/contacts/${id}/follow-up`, body ? { body } : {}),
  snooze: (id: string, days: number) => post<ContactView>(`/api/contacts/${id}/snooze`, { days }),
  markLost: (id: string) => post<ContactView>(`/api/contacts/${id}/lost`),
  takeOver: (id: string) => post<ContactView>(`/api/contacts/${id}/takeover`),
  release: (id: string) => post<ContactView>(`/api/contacts/${id}/release`),
  expectPayment: (id: string, body: { amount: number; dueDate: string }) => post<ContactView>(`/api/contacts/${id}/payment-expected`, body),
  markPaid: (id: string, body: { amount: number; method: PaymentMethod }) => post<ContactView>(`/api/contacts/${id}/paid`, body),
  payments: () => get<PaymentView[]>('/api/payments'),

  organization: () => get<OrganizationView>('/api/organization'),
  updateOrganization: (body: Partial<Omit<OrganizationView, 'settings' | 'catalog' | 'id' | 'createdAt'>> & { settings?: Partial<OrgSettings> }) =>
    request<OrganizationView>('PATCH', '/api/organization', body),
  saveCatalog: (items: CatalogEntry[]) => request<CatalogEntry[]>('PUT', '/api/organization/catalog', items),

  providers: () => get<{ providers: ProviderPreset[]; acceptedFiles: string }>('/api/assistant/providers'),
  aiSettings: () => get<AiSettingsView>('/api/assistant/settings'),
  saveAiSettings: (body: AiSettingsInput) => request<AiSettingsView>('PUT', '/api/assistant/settings', body),
  models: (body: Omit<AiSettingsInput, 'model'>) => post<{ models: string[]; savedKey: boolean }>('/api/assistant/models', body),
  updateAssistantProfile: (body: { assistantName?: string; assistantInstructions?: string }) =>
    request<{ assistantName: string; assistantInstructions: string }>('PATCH', '/api/assistant/profile', body),
  chat: (messages: ChatTurn[]) => post<AssistantReply>('/api/assistant/chat', { messages }),
  knowledge: () => get<KnowledgeSourceView[]>('/api/knowledge'),
  knowledgeSource: (id: string) => get<KnowledgeSourceView & { excerpt: string }>(`/api/knowledge/${id}`),
  addKnowledgeText: (body: { title: string; text: string }) => post<KnowledgeSourceView>('/api/knowledge/text', body),
  addKnowledgeFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<KnowledgeSourceView>('POST', '/api/knowledge/files', form);
  },
  removeKnowledge: (id: string) => request<void>('DELETE', `/api/knowledge/${id}`),

  demoClientMessage: (body: { phone: string; name: string; body: string }) => post<ContactView>('/api/demo/client-message', body),
  askOwner: (question: string) => post<OwnerAnswer>('/api/owner/ask', { question }),

  whatsapp: () => get<WhatsAppStatus>('/api/whatsapp'),
  connectWhatsapp: () => post<WhatsAppStatus>('/api/whatsapp/connect'),
  demoScan: () => post<WhatsAppStatus>('/api/demo/scan'),
  adminOrganizations: () => get<AdminOrganization[]>('/api/admin/organizations'),
  setOrganizationDriver: (id: string, driver: DriverName) =>
    request<WhatsAppStatus>('PUT', `/api/admin/organizations/${id}/whatsapp-driver`, { driver }),
  disconnectWhatsapp: () => post<WhatsAppStatus>('/api/whatsapp/disconnect'),
};
