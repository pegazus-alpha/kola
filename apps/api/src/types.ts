// Types des réponses de l'API, partagés avec l'app web (import de type uniquement).
import type { Organization, Payment } from './db/schema.js';

export type { ContactView, MessageView, WakeView } from './modules/contacts/view.js';
export type { SessionInfo } from './modules/auth/service.js';

/** Forme JSON d'un objet : les dates deviennent des chaînes ISO. */
export type Jsonify<T> = T extends Date ? string : T extends (infer U)[] ? Jsonify<U>[] : T extends object ? { [K in keyof T]: Jsonify<T[K]> } : T;

export interface CatalogEntry {
  name: string;
  price: number;
  unit: string;
}

export type OrganizationView = Jsonify<Organization> & { catalog: CatalogEntry[] };
export type PaymentView = Jsonify<Payment>;
export type { OrgSettings } from './db/schema.js';
export type { AiSettingsView, AssistantReply, AiSettingsInput } from './modules/assistant/service.js';
export type { KnowledgeSourceView } from './modules/knowledge/service.js';
export type { ProviderPreset } from './ai/providers.js';
export type { WhatsAppStatus } from './whatsapp/manager.js';
export type { DriverName } from './whatsapp/driver.js';

/** Une entreprise vue depuis la page d'administration. */
export interface AdminOrganization {
  id: string;
  name: string;
  ownerEmail: string | null;
  createdAt: string;
  whatsapp: {
    state: import('./whatsapp/driver.js').ConnectionState;
    phone: string | null;
    driver: import('./whatsapp/driver.js').DriverName;
    error: string | null;
  };
}
