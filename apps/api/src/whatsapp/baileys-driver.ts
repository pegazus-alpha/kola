import { rm } from 'node:fs/promises';
import type { WAMessage, WASocket } from '@whiskeysockets/baileys';
import { phoneFromJid, type DriverOptions, type WhatsAppDriver } from './driver.js';

/** Texte d'un message, quel que soit son type (texte, réponse citée, légende de photo…). */
export function textOf(message: WAMessage['message']): string | null {
  const m = message?.ephemeralMessage?.message ?? message?.viewOnceMessage?.message ?? message;
  return (
    m?.conversation ??
    m?.extendedTextMessage?.text ??
    m?.imageMessage?.caption ??
    m?.videoMessage?.caption ??
    m?.documentMessage?.caption ??
    m?.buttonsResponseMessage?.selectedDisplayText ??
    m?.listResponseMessage?.title ??
    null
  );
}

const silentLogger = {
  level: 'silent',
  child: () => silentLogger,
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
};

export class BaileysDriver implements WhatsAppDriver {
  readonly name = 'baileys' as const;
  private sock: WASocket | null = null;
  private stopping = false;
  /** Identifiant WhatsApp réel de chaque numéro (les comptes récents écrivent en « @lid »). */
  private jids = new Map<string, string>();
  /** Fermetures d'affilée sans QR ni connexion : au-delà, WhatsApp est injoignable depuis le serveur. */
  private failures = 0;
  static readonly MAX_FAILURES = 5;

  constructor(private readonly o: DriverOptions) {}

  async start(): Promise<void> {
    const baileys = await import('@whiskeysockets/baileys');
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = baileys;
    const makeWASocket = baileys.default;
    this.stopping = false;
    const { state, saveCreds } = await useMultiFileAuthState(this.o.sessionDir);
    const version = await fetchLatestBaileysVersion()
      .then((v) => v.version)
      .catch(() => undefined);
    this.o.events.onState('connexion');
    const sock = makeWASocket({
      auth: state,
      ...(version && { version }),
      logger: silentLogger as never,
      browser: Browsers.ubuntu('Kola'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (u) => {
      if (u.qr) {
        this.failures = 0;
        this.o.events.onState('qr');
        this.o.events.onQr(u.qr);
      }
      if (u.connection === 'open') {
        this.failures = 0;
        this.o.events.onState('connecte');
        this.o.events.onReady(sock.user?.id ? phoneFromJid(sock.user.id) : null);
      }
      if (u.connection === 'close') {
        const code = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        this.sock = null;
        if (loggedOut) {
          // Appareil retiré depuis le téléphone : la session ne sert plus, le prochain scan repart de zéro.
          void rm(this.o.sessionDir, { recursive: true, force: true }).finally(() => {
            this.o.events.onState('deconnecte');
            this.o.events.onClosed(true);
          });
          return;
        }
        if (this.stopping) {
          this.o.events.onState('arrete');
          this.o.events.onClosed(false);
          return;
        }
        if (++this.failures >= BaileysDriver.MAX_FAILURES) {
          this.o.events.onFailed('Le serveur n’arrive pas à joindre WhatsApp. Vérifiez sa connexion à internet, puis réessayez.');
          return;
        }
        this.o.events.onState('reconnexion');
        this.o.events.onClosed(false);
        setTimeout(() => this.start().catch(this.o.events.onError), 3000 * this.failures);
      }
    });
    sock.ev.on('messages.upsert', ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages) {
        const jid = m.key.remoteJid ?? '';
        if (m.key.fromMe || jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter')) continue;
        const text = textOf(m.message);
        if (!text) continue;
        const alt = (m.key as { remoteJidAlt?: string; senderPn?: string }).remoteJidAlt ?? (m.key as { senderPn?: string }).senderPn;
        const phone = phoneFromJid(jid.endsWith('@lid') && alt ? alt : jid);
        this.jids.set(phone, jid);
        const at = m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000) : new Date();
        this.o.events.onMessage({ phone, name: m.pushName ?? '', text, at });
      }
    });
  }

  async send(phone: string, text: string): Promise<void> {
    if (!this.sock) throw new Error('WhatsApp n’est pas connecté');
    await this.sock.sendMessage(this.jids.get(phone) ?? `${phone}@s.whatsapp.net`, { text });
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.sock?.end(undefined);
    this.sock = null;
  }

  async logout(): Promise<void> {
    this.stopping = true;
    await this.sock?.logout().catch(() => undefined);
    this.sock = null;
    await rm(this.o.sessionDir, { recursive: true, force: true });
  }
}
