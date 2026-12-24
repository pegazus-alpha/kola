// Adaptateur Baileys (@whiskeysockets/baileys). Session sauvegardée dans WA_AUTH_DIR (défaut : ./auth/baileys).
import { WhatsAppAdapter, textOfBaileysMessage, phoneFromJid } from './index.js';

export class BaileysAdapter extends WhatsAppAdapter {
  constructor(opts) { super(opts); this.driver = 'baileys'; this.sock = null; this.stopping = false; }

  async start() {
    const mod = await import('@whiskeysockets/baileys').catch(() => {
      throw new Error('Baileys n\u2019est pas installé : lancez « npm install » (dépendance @whiskeysockets/baileys).');
    });
    const makeWASocket = mod.default?.default || mod.default || mod.makeWASocket;
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = mod;
    const authDir = this.opts.authDir || process.env.WA_AUTH_DIR || './auth/baileys';
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); } catch { /* version par défaut de la bibliothèque */ }
    const silent = { level: 'silent', child() { return silent; }, trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} };
    this.setState('connexion');
    const sock = makeWASocket({ auth: state, version, logger: this.opts.logger || silent, browser: Browsers?.ubuntu?.('Kola'), markOnlineOnConnect: false, syncFullHistory: false });
    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (u) => {
      if (u.qr) { this.qr = u.qr; this.setState('qr'); this.emit('qr', u.qr); }
      if (u.connection === 'open') {
        this.qr = null; this.me = phoneFromJid(sock.user?.id || ''); this.setState('connecte'); this.emit('ready', this.me);
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason?.loggedOut;
        this.setState(loggedOut ? 'deconnecte' : 'reconnexion');
        this.emit('disconnected', { code, loggedOut });
        if (!loggedOut && !this.stopping) setTimeout(() => this.start().catch((e) => this.emit('error', e)), 3000);
      }
    });
    sock.ev.on('messages.upsert', ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages) {
        const jid = m.key?.remoteJid || '';
        if (m.key?.fromMe || jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter')) continue;
        const text = textOfBaileysMessage(m.message || {});
        if (!text) continue;
        // Les comptes récents peuvent arriver en identifiant « @lid » : on prend le vrai numéro s'il est fourni.
        const pnJid = jid.endsWith('@lid') ? (m.key.senderPn || m.key.remoteJidAlt || jid) : jid;
        const phone = phoneFromJid(pnJid);
        this.rememberJid(phone, jid);
        const at = m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000) : new Date();
        this.emit('message', { phone, name: m.pushName || '', text, at, jid });
      }
    });
  }

  async send(phone, text) {
    if (!this.sock || this.state !== 'connecte') return { ok: false, reason: 'WhatsApp n\u2019est pas connecté' };
    const jid = this.jids.get(phone) || `${phone}@s.whatsapp.net`;
    try { await this.sock.sendMessage(jid, { text }); return { ok: true }; } catch (e) { return { ok: false, reason: e.message }; }
  }
  async stop() { this.stopping = true; try { this.sock?.end?.(); } catch { /* rien */ } this.setState('arrete'); }
}
