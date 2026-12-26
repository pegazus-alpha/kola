// Démo : le vrai cœur Kola tourne dans le navigateur (données d'exemple, enregistrées dans ce navigateur).
// Aucune connexion WhatsApp ici : le volet de droite permet d'écrire à la place d'un client pour tester l'agent.
import { Kola } from './core/kola.js';
import { viewState } from './core/view.js';
import { seedDemo } from './core/seed.js';
import { addDays } from './core/dates.js';

const KEY = 'kola-demo-v4';
export async function createLocalBackend() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  let offset = saved?.offset || 0;
  const clock = () => addDays(new Date(), offset);
  const quietWa = { send: async () => ({ ok: true }) };
  let kola = new Kola({ state: saved?.state, clock, whatsapp: quietWa });
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ state: kola.state, offset })); } catch { /* stockage indisponible */ } };
  async function fresh() {
    offset = 0;
    kola = new Kola({ clock, whatsapp: quietWa });
    kola.state.settings.autoReply = true;
    await seedDemo(kola);
    await kola.tick(); // message de 7 h du gérant
    persist();
  }
  if (!saved) await fresh();
  const run = async (fn) => { const out = await fn(); persist(); return JSON.parse(JSON.stringify(out ?? { ok: true })); };
  return {
    mode: 'demo',
    state: async () => JSON.parse(JSON.stringify(viewState(kola, { mode: 'demo', offset, whatsapp: { driver: 'démo', state: 'demo' } }))),
    messages: async (id) => JSON.parse(JSON.stringify(kola.messagesOf(id))),
    addContact: (b) => run(() => kola.addContact(b)),
    updateContact: (id, b) => run(() => kola.updateContact(id, b)),
    send: (id, text) => run(() => kola.sendMessage(id, text, { by: 'humain' })),
    followUp: (id, text) => run(() => kola.sendFollowUp(id, text)),
    takeover: (id) => run(() => kola.takeOver(id)),
    release: (id) => run(() => kola.release(id)),
    snooze: (id, days) => run(() => kola.snooze(id, days)),
    lost: (id) => run(() => kola.markLost(id)),
    paymentLink: (id, b) => run(() => kola.createPaymentLink(id, b)),
    confirmPayment: (id) => run(() => kola.confirmPayment(id)),
    updateBusiness: (b) => run(() => Object.assign(kola.state.business, b)),
    updateSettings: (b) => run(() => Object.assign(kola.state.settings, b)),
    sendBriefing: () => run(() => kola.notifyOwner(kola.briefing().text)),
    inbound: (b) => run(() => kola.handleInbound(b)),
    advance: (days) => run(async () => { offset += days; return kola.tick(); }),
    reset: () => run(fresh),
  };
}
