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
  phone: string | null;
  /** QR à scanner, en image (data URL), tant que l'état vaut « qr ». */
  qr: string | null;
}

interface Session {
  driver: WhatsAppDriver;
  state: ConnectionState;
  phone: string | null;
  qr: string | null;
}

export interface ManagerOptions {
  db: Database;
  dataDir: string;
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
      ? { state: s.state, driver: s.driver.name, phone: s.phone, qr: s.state === 'qr' ? s.qr : null }
      : { state: 'arrete', driver: null, phone: null, qr: null };
  }

  async connect(organizationId: string, name: DriverName): Promise<WhatsAppStatus> {
    const current = this.sessions.get(organizationId);
    if (current && current.driver.name === name && current.state !== 'deconnecte') return this.status(organizationId);
    await current?.driver.stop();
    const sessionDir = path.resolve(this.o.dataDir, 'whatsapp', organizationId, name);
    const session: Session = { state: 'connexion', phone: null, qr: null, driver: undefined as unknown as WhatsAppDriver };
    session.driver = await this.load(name, {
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
          void this.save(organizationId, { driver: name, phone, active: true });
        },
        onClosed: (loggedOut) => {
          if (loggedOut) void this.save(organizationId, { driver: name, active: false });
        },
        onMessage: (message) => {
          this.handler(organizationId, message).catch((e) => this.log(`Message entrant non traité (${organizationId})`, e));
        },
        onError: (e) => this.log(`WhatsApp (${organizationId})`, e),
      },
    });
    this.sessions.set(organizationId, session);
    await this.save(organizationId, { driver: name, active: true });
    session.driver.start().catch((e) => {
      session.state = 'deconnecte';
      this.log(`Connexion WhatsApp impossible (${organizationId})`, e);
    });
    return this.status(organizationId);
  }

  /** Délie le numéro : il faudra rescanner un QR. */
  async disconnect(organizationId: string): Promise<WhatsAppStatus> {
    const s = this.sessions.get(organizationId);
    this.sessions.delete(organizationId);
    await s?.driver.logout();
    await this.save(organizationId, { driver: s?.driver.name ?? 'baileys', active: false });
    return this.status(organizationId);
  }

  /** Rouvre au démarrage les numéros reliés avant l'arrêt du serveur. */
  async restore(): Promise<void> {
    const rows = await this.o.db.select().from(whatsappConnections).where(eq(whatsappConnections.active, true));
    for (const row of rows) await this.connect(row.organizationId, row.driver).catch((e) => this.log('Reprise WhatsApp impossible', e));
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
