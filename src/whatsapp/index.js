// Kola — connexion WhatsApp, au choix (comme OpenWA) :
//   WA_DRIVER=baileys   → @whiskeysockets/baileys (protocole WhatsApp Web direct, léger, sans navigateur)
//   WA_DRIVER=wwebjs    → whatsapp-web.js (pilote un vrai WhatsApp Web dans Chromium via Puppeteer)
// Les deux exposent la même interface : start(), send(phone, text), status(), stop(), et des événements
// 'qr' | 'ready' | 'disconnected' | 'message' ({ phone, name, text, at, jid }).
// Liaison d'un numéro : scanner le QR depuis WhatsApp > Appareils connectés, sur le téléphone de la PME.
// Attention : ces bibliothèques ne sont pas officielles ; Meta peut bloquer un numéro qui envoie beaucoup
// de messages non sollicités. L'offre Pro prévoit la migration vers l'API officielle WhatsApp Business Cloud.
import { EventEmitter } from 'node:events';

export class WhatsAppAdapter extends EventEmitter {
  constructor(opts = {}) { super(); this.opts = opts; this.state = 'arrete'; this.qr = null; this.me = null; this.jids = new Map(); }
  status() { return { driver: this.driver, state: this.state, qr: this.qr, me: this.me }; }
  setState(s) { this.state = s; this.emit('state', s); }
  rememberJid(phone, jid) { if (phone && jid) this.jids.set(phone, jid); }
}

export async function createWhatsApp(driver = process.env.WA_DRIVER || 'baileys', opts = {}) {
  if (driver === 'wwebjs' || driver === 'whatsapp-web.js') {
    const { WwebjsAdapter } = await import('./wwebjs.js');
    return new WwebjsAdapter(opts);
  }
  if (driver === 'baileys') {
    const { BaileysAdapter } = await import('./baileys.js');
    return new BaileysAdapter(opts);
  }
  if (driver === 'aucun' || driver === 'none') {
    const a = new WhatsAppAdapter(opts); a.driver = 'aucun';
    a.start = async () => a.setState('desactive');
    a.send = async () => ({ ok: false, reason: 'WhatsApp désactivé (WA_DRIVER=aucun)' });
    a.stop = async () => {};
    return a;
  }
  throw new Error(`WA_DRIVER inconnu : ${driver} (valeurs : baileys, wwebjs, aucun)`);
}

/** Texte d'un message, quel que soit son type (texte simple, réponse citée, légende de photo…). */
export function textOfBaileysMessage(msg = {}) {
  const m = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg;
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption
    || m.documentMessage?.caption || m.buttonsResponseMessage?.selectedDisplayText || m.listResponseMessage?.title || null;
}
export const phoneFromJid = (jid = '') => jid.split('@')[0].split(':')[0];
