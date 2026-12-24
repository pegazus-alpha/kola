// Adaptateur whatsapp-web.js. Nécessite Chromium (téléchargé par Puppeteer à l'installation,
// ou CHROME_PATH vers un Chrome/Chromium existant). Session sauvegardée dans WA_AUTH_DIR (défaut : ./auth/wwebjs).
import { WhatsAppAdapter, phoneFromJid } from './index.js';

export class WwebjsAdapter extends WhatsAppAdapter {
  constructor(opts) { super(opts); this.driver = 'wwebjs'; this.client = null; }

  async start() {
    const mod = await import('whatsapp-web.js').catch(() => {
      throw new Error('whatsapp-web.js n\u2019est pas installé : lancez « npm install ».');
    });
    const { Client, LocalAuth } = mod.default || mod;
    const dataPath = this.opts.authDir || process.env.WA_AUTH_DIR || './auth/wwebjs';
    const puppeteer = { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] };
    if (process.env.CHROME_PATH) puppeteer.executablePath = process.env.CHROME_PATH;
    const client = new Client({ authStrategy: new LocalAuth({ clientId: 'kola', dataPath }), puppeteer });
    this.client = client;
    this.setState('connexion');
    client.on('qr', (qr) => { this.qr = qr; this.setState('qr'); this.emit('qr', qr); });
    client.on('ready', () => { this.qr = null; this.me = client.info?.wid?.user || null; this.setState('connecte'); this.emit('ready', this.me); });
    client.on('auth_failure', (m) => { this.setState('deconnecte'); this.emit('disconnected', { reason: m, loggedOut: true }); });
    client.on('disconnected', (reason) => { this.setState('deconnecte'); this.emit('disconnected', { reason, loggedOut: reason === 'LOGOUT' }); });
    client.on('message', async (msg) => {
      try {
        if (msg.fromMe || msg.isStatus || msg.from.endsWith('@g.us') || msg.from === 'status@broadcast') return;
        if (!msg.body) return;
        let phone = phoneFromJid(msg.from), name = '';
        try { const ct = await msg.getContact(); name = ct.pushname || ct.name || ''; if (ct.number) phone = ct.number; } catch { /* contact non lisible */ }
        this.rememberJid(phone, msg.from);
        this.emit('message', { phone, name, text: msg.body, at: new Date((msg.timestamp || Date.now() / 1000) * 1000), jid: msg.from });
      } catch (e) { this.emit('error', e); }
    });
    await client.initialize();
  }

  async send(phone, text) {
    if (!this.client || this.state !== 'connecte') return { ok: false, reason: 'WhatsApp n\u2019est pas connecté' };
    try { await this.client.sendMessage(this.jids.get(phone) || `${phone}@c.us`, text); return { ok: true }; } catch (e) { return { ok: false, reason: e.message }; }
  }
  async stop() { try { await this.client?.destroy(); } catch { /* rien */ } this.setState('arrete'); }
}
