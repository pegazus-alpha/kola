import { rm } from 'node:fs/promises';
import { phoneFromJid, type DriverOptions, type WhatsAppDriver } from './driver.js';

// whatsapp-web.js est facultatif (il demande Chromium) : types minimaux pour ce qu'on utilise.
interface WwebMessage {
  from: string;
  body: string;
  fromMe: boolean;
  isStatus: boolean;
  timestamp?: number;
  getContact(): Promise<{ pushname?: string; name?: string; number?: string }>;
}
interface WwebClient {
  on(event: 'qr', cb: (qr: string) => void): void;
  on(event: 'ready', cb: () => void): void;
  on(event: 'auth_failure' | 'disconnected', cb: (reason: string) => void): void;
  on(event: 'message', cb: (m: WwebMessage) => void): void;
  info?: { wid?: { user?: string } };
  initialize(): Promise<void>;
  sendMessage(chatId: string, text: string): Promise<unknown>;
  destroy(): Promise<void>;
  logout(): Promise<void>;
}

/**
 * Pilote un vrai WhatsApp Web dans Chromium. Chemin du navigateur : CHROME_PATH,
 * sinon celui que Puppeteer a téléchargé.
 */
export class WwebjsDriver implements WhatsAppDriver {
  readonly name = 'wwebjs' as const;
  private client: WwebClient | null = null;
  private jids = new Map<string, string>();

  constructor(private readonly o: DriverOptions) {}

  async start(): Promise<void> {
    const mod = (await import('whatsapp-web.js').catch(() => {
      throw new Error('whatsapp-web.js n’est pas installé sur ce serveur. Choisissez Baileys, ou installez-le avec Chromium.');
    })) as { default?: unknown } & Record<string, unknown>;
    const lib = (mod.default ?? mod) as { Client: new (o: unknown) => WwebClient; LocalAuth: new (o: unknown) => unknown };
    const puppeteer: Record<string, unknown> = { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] };
    if (process.env.CHROME_PATH) puppeteer.executablePath = process.env.CHROME_PATH;
    const client = new lib.Client({ authStrategy: new lib.LocalAuth({ clientId: 'kola', dataPath: this.o.sessionDir }), puppeteer });
    this.client = client;
    const e = this.o.events;
    e.onState('connexion');
    client.on('qr', (qr) => {
      e.onState('qr');
      e.onQr(qr);
    });
    client.on('ready', () => {
      e.onState('connecte');
      e.onReady(client.info?.wid?.user ?? null);
    });
    client.on('auth_failure', () => {
      void rm(this.o.sessionDir, { recursive: true, force: true }).finally(() => {
        e.onState('deconnecte');
        e.onClosed(true);
      });
    });
    client.on('disconnected', (reason) => {
      const loggedOut = reason === 'LOGOUT';
      void (loggedOut ? rm(this.o.sessionDir, { recursive: true, force: true }) : Promise.resolve()).finally(() => {
        e.onState('deconnecte');
        e.onClosed(loggedOut);
      });
    });
    client.on('message', (msg) => {
      void (async () => {
        if (msg.fromMe || msg.isStatus || msg.from.endsWith('@g.us') || msg.from === 'status@broadcast' || !msg.body) return;
        let phone = phoneFromJid(msg.from);
        let name = '';
        try {
          const contact = await msg.getContact();
          name = contact.pushname ?? contact.name ?? '';
          if (contact.number) phone = contact.number;
        } catch {
          /* contact illisible : on garde l'identifiant */
        }
        this.jids.set(phone, msg.from);
        e.onMessage({ phone, name, text: msg.body, at: new Date((msg.timestamp ?? Date.now() / 1000) * 1000) });
      })().catch(e.onError);
    });
    await client.initialize().catch((err: unknown) => {
      e.onFailed(
        `whatsapp-web.js n’a pas pu démarrer : ${err instanceof Error ? err.message.slice(0, 160) : 'erreur inconnue'}. Chromium est-il installé sur le serveur ?`,
      );
    });
  }

  async send(phone: string, text: string): Promise<void> {
    if (!this.client) throw new Error('WhatsApp n’est pas connecté');
    await this.client.sendMessage(this.jids.get(phone) ?? `${phone}@c.us`, text);
  }

  async stop(): Promise<void> {
    await this.client?.destroy().catch(() => undefined);
    this.client = null;
  }

  async logout(): Promise<void> {
    await this.client?.logout().catch(() => undefined);
    await this.stop();
    await rm(this.o.sessionDir, { recursive: true, force: true });
  }
}
