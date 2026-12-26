import path from 'node:path';
import { eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import type { Database } from '../db/client.js';
import { whatsappConnections } from '../db/schema.js';
import {
  loadDriver as defaultLoader,
  type ConnectionState,
  type DriverName,
  type DriverOptions,
  type IncomingMessage,
  type WhatsAppDriver,
} from './driver.js';
import type { MessageGateway, SendResult } from './gateway.js';

export interface WhatsAppStatus {
  state: ConnectionState;
  driver: DriverName | null;
  /** Ce qui empêche la connexion, à montrer tel quel. */
  error: string | null;
  /** Aperçu sans serveur seulement : WhatsApp y est simulé. */
  simulated?: boolean;
  phone: string | null;
  /** QR à scanner, en image (data URL), tant que l'état vaut « qr ». */
  qr: string | null;
}

interface Session {
  driver: WhatsAppDriver;
  state: ConnectionState;
  phone: string | null;
  qr: string | null;
  error: string | null;
}

export interface ManagerOptions {
  db: Database;
  dataDir: string;
  /** Bibliothèque des entreprises pour lesquelles l'administrateur n'a rien choisi. */
  defaultDriver?: DriverName;
  log?: (msg: string, err?: unknown) => void;
  loadDriver?: (name: DriverName, options: DriverOptions) => Promise<WhatsAppDriver>;
}

/** Une connexion WhatsApp par entreprise, ouverte à la demande et rouverte au démarrage. */
export class WhatsAppManager implements MessageGateway {
  private sessions = new Map<string, Session>();
  private handler: (organizationId: string, message: IncomingMessage) => Promise<void> = async () => {};
  private readonly load: NonNullable<ManagerOptions['loadDriver']>;
  private readonly log: NonNullable<ManagerOptions['log']>;

  constructor(private readonly o: ManagerOptions) {
    this.load = o.loadDriver ?? defaultLoader;
    this.log = o.log ?? ((m, e) => console.error(m, e ?? ''));
  }

  /** Traitement des messages reçus (l'agent), branché une fois l'application construite. */
  onMessage(handler: (organizationId: string, message: IncomingMessage) => Promise<void>) {
    this.handler = handler;
  }

  status(organizationId: string): WhatsAppStatus {
    const s = this.sessions.get(organizationId);
    return s
      ? { state: s.state, driver: s.driver.name, phone: s.phone, qr: s.state === 'qr' ? s.qr : null, error: s.state === 'erreur' ? s.error : null }
      : { state: 'arrete', driver: null, phone: null, qr: null, error: null };
  }

  isConnected(organizationId: string): boolean {
    return this.sessions.get(organizationId)?.state === 'connecte';
  }

  /** Bibliothèque retenue pour une entreprise : celle choisie par l'administrateur, sinon celle par défaut. */
  async driverOf(organizationId: string): Promise<DriverName> {
    const [row] = await this.o.db.select().from(whatsappConnections).where(eq(whatsappConnections.organizationId, organizationId));
    return row?.driver ?? this.o.defaultDriver ?? 'baileys';
  }

  /** L'entreprise relie son numéro : elle ne choisit rien, la bibliothèque est celle de l'administrateur. */
  async connect(organizationId: string, name?: DriverName): Promise<WhatsAppStatus> {
    const driver = name ?? (await this.driverOf(organizationId));
    const current = this.sessions.get(organizationId);
    if (current && current.driver.name === driver && !['deconnecte', 'erreur', 'arrete'].includes(current.state)) return this.status(organizationId);
    await current?.driver.stop();
    const sessionDir = path.resolve(this.o.dataDir, 'whatsapp', organizationId, driver);
    const session: Session = { state: 'connexion', phone: null, qr: null, error: null, driver: undefined as unknown as WhatsAppDriver };
    session.driver = await this.load(driver, {
      sessionDir,
      events: {
        onState: (state) => (session.state = state),
        onQr: (qr) => {
          QRCode.toDataURL(qr, { margin: 1, width: 320 })
            .then((url) => (session.qr = url))
            .catch((e) => this.log('QR illisible', e));
        },
        onReady: (phone) => {
          session.phone = phone;
          session.qr = null;
          void this.save(organizationId, { driver, phone, active: true });
        },
        onClosed: (loggedOut) => {
          if (loggedOut) {
            session.phone = null;
            void this.save(organizationId, { driver, active: false });
          }
        },
        onMessage: (message) => {
          this.handler(organizationId, message).catch((e) => this.log(`Message entrant non traité (${organizationId})`, e));
        },
        onError: (e) => this.log(`WhatsApp (${organizationId})`, e),
        onFailed: (message) => {
          session.state = 'erreur';
          session.error = message;
          void session.driver.stop();
        },
      },
    });
    this.sessions.set(organizationId, session);
    await this.save(organizationId, { driver, active: true });
    session.driver.start().catch((e) => {
      session.state = 'erreur';
      session.error = `La connexion n’a pas pu démarrer : ${e instanceof Error ? e.message.slice(0, 160) : 'erreur inconnue'}`;
      this.log(`Connexion WhatsApp impossible (${organizationId})`, e);
    });
    return this.status(organizationId);
  }

  /**
   * Changement de bibliothèque par l'administrateur. Les deux gardent des sessions distinctes :
   * si le numéro était relié, l'entreprise devra scanner un nouveau QR.
   */
  async setDriver(organizationId: string, name: DriverName): Promise<WhatsAppStatus> {
    const s = this.sessions.get(organizationId);
    await this.save(organizationId, { driver: name, active: !!s });
    if (s && s.driver.name !== name) {
      this.sessions.delete(organizationId);
      await s.driver.logout().catch(() => undefined);
      return this.connect(organizationId, name);
    }
    return this.status(organizationId);
  }

  /** Délie le numéro : il faudra rescanner un QR. */
  async disconnect(organizationId: string): Promise<WhatsAppStatus> {
    const s = this.sessions.get(organizationId);
    this.sessions.delete(organizationId);
    await s?.driver.logout();
    await this.save(organizationId, { driver: s?.driver.name ?? (await this.driverOf(organizationId)), active: false });
    return this.status(organizationId);
  }

  /** Rouvre au démarrage les numéros reliés avant l'arrêt du serveur. */
  async restore(): Promise<void> {
    const rows = await this.o.db.select().from(whatsappConnections).where(eq(whatsappConnections.active, true));
    for (const row of rows) await this.connect(row.organizationId, row.driver).catch((e) => this.log('Reprise WhatsApp impossible', e));
  }

  /** État de toutes les entreprises, pour la page d'administration. */
  async overview(): Promise<Map<string, WhatsAppStatus & { driver: DriverName }>> {
    const rows = await this.o.db.select().from(whatsappConnections);
    const saved = new Map(rows.map((r) => [r.organizationId, r]));
    const out = new Map<string, WhatsAppStatus & { driver: DriverName }>();
    for (const [id, row] of saved)
      out.set(id, { ...this.status(id), driver: this.sessions.get(id)?.driver.name ?? row.driver, phone: this.status(id).phone ?? row.phone });
    for (const id of this.sessions.keys()) if (!out.has(id)) out.set(id, { ...this.status(id), driver: this.sessions.get(id)!.driver.name });
    return out;
  }

  async shutdown(): Promise<void> {
    await Promise.all([...this.sessions.values()].map((s) => s.driver.stop().catch(() => undefined)));
    this.sessions.clear();
  }

  async send(organizationId: string, phone: string, text: string): Promise<SendResult> {
    const s = this.sessions.get(organizationId);
    if (!s || s.state !== 'connecte') return { ok: false, error: 'WhatsApp non connecté' };
    try {
      await s.driver.send(phone, text);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Envoi impossible' };
    }
  }

  private async save(organizationId: string, values: { driver: DriverName; phone?: string | null; active: boolean }) {
    const set = { ...values, updatedAt: new Date() };
    await this.o.db
      .insert(whatsappConnections)
      .values({ organizationId, ...set })
      .onConflictDoUpdate({ target: whatsappConnections.organizationId, set })
      .catch((e) => this.log('Sauvegarde de la connexion WhatsApp impossible', e));
  }
}
