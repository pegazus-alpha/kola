// Kola — cœur de l'application : CRM, agent conversationnel, passage de main, relances, paiements, briefing.
// Indépendant du transport : WhatsApp (Baileys ou whatsapp-web.js), IA et paiements sont injectés.
import { classifyMessage } from './intent.js';
import { parseAmount, formatFCFA } from './amounts.js';
import { startOfDay, addDays, diffDays, isoDay, formatDay } from './dates.js';
import { computeWake, compareWake, bigQuoteThreshold, suggestFollowUp, LEVELS } from './engine.js';
import { MockAI } from './ai.js';
import { ManualPaymentProvider, paymentMessage, OPERATORS } from './payments.js';

export const STAGES = { nouveau: 'Nouveau', discussion: 'En discussion', devis: 'Devis envoyé', gagne: 'Gagné', client: 'Client', perdu: 'Perdu' };

export function emptyState() {
  return {
    version: 1,
    business: { name: 'Mon entreprise', ownerName: '', ownerPhone: '', address: '', hours: '', catalog: [], mtnNumber: '', orangeNumber: '' },
    settings: { plan: 'gratuit', autoReply: true, autoFollowUp: false, briefingHour: 7, thresholdMultiplier: 2, manualThreshold: null, lastBriefingDay: null, appUrl: '' },
    contacts: [], messages: [], payments: [], log: [],
  };
}
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export function normalizePhone(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (d.length === 9 && d.startsWith('6')) d = '237' + d; // numéros mobiles camerounais
  return d;
}

export class Kola {
  /**
   * @param {object} o
   * @param {object} o.state     état persistant (JSON)
   * @param {object} o.whatsapp  adaptateur { send(phone, text) } — Baileys ou whatsapp-web.js (voir src/whatsapp)
   * @param {object} o.ai        fournisseur d'IA { classify, reply } — MockAI par défaut
   * @param {object} o.payments  fournisseur de liens de paiement
   * @param {function} o.clock   () => Date (horloge injectable pour les tests et la démo)
   */
  constructor({ state, whatsapp, ai, payments, clock, onChange } = {}) {
    this.state = state || emptyState();
    this.whatsapp = whatsapp || { send: async () => ({ ok: false, reason: 'WhatsApp non connecté' }) };
    this.ai = ai || new MockAI();
    this.payments = payments || new ManualPaymentProvider({ merchant: { mtnNumber: this.state.business.mtnNumber, orangeNumber: this.state.business.orangeNumber } });
    this.clock = clock || (() => new Date());
    this.onChange = onChange || (() => {});
  }
  now() { return this.clock(); }
  changed(kind, data) { this.state.log.unshift({ at: this.now().toISOString(), kind, ...data }); this.state.log.length = Math.min(this.state.log.length, 300); this.onChange(kind, data); }

  // ---------- Contacts ----------
  contact(id) { return this.state.contacts.find((c) => c.id === id); }
  findByPhone(phone) { const p = normalizePhone(phone); return this.state.contacts.find((c) => c.phone === p); }
  addContact({ name, phone, company = '', source = 'manuel', notes = '', quoteAmount = null, stage }) {
    const existing = phone && this.findByPhone(phone);
    if (existing) return existing;
    const at = this.now().toISOString();
    const c = { id: uid('c'), name: name || '', phone: normalizePhone(phone), company, source, notes, stage: stage || (quoteAmount ? 'devis' : 'nouveau'),
      createdAt: at, lastIntent: 'nouveau', quoteAmount: quoteAmount || null, quoteSentAt: quoteAmount ? at : null, followUpsWithoutReply: 0, handoff: null };
    this.state.contacts.push(c);
    this.changed('contact_cree', { contactId: c.id });
    return c;
  }
  /** Modifications humaines (correction ou ajout après une visite en présentiel). */
  updateContact(id, patch) {
    const c = this.contact(id); if (!c) throw new Error('Contact introuvable');
    const allowed = ['name', 'company', 'notes', 'stage', 'quoteAmount', 'promiseDate', 'contractEnd', 'manualWake', 'phone'];
    for (const k of allowed) if (k in patch) c[k] = patch[k] === '' ? null : patch[k];
    if ('phone' in patch) c.phone = normalizePhone(patch.phone);
    if ('quoteAmount' in patch && c.quoteAmount && !c.quoteSentAt) { c.quoteSentAt = this.now().toISOString(); if (['nouveau', 'discussion'].includes(c.stage)) c.stage = 'devis'; }
    if ('quoteAmount' in patch) c.quoteAmount = c.quoteAmount ? Number(c.quoteAmount) : null;
    if (patch.promiseDate) c.lastIntent = 'promesse_datee';
    this.changed('contact_modifie', { contactId: id });
    return c;
  }
  snooze(id, days) { const c = this.contact(id); c.snoozedUntil = isoDay(addDays(this.now(), days)); c.manualWake = null; this.changed('reporte', { contactId: id, days }); return c; }
  markLost(id) { const c = this.contact(id); c.stage = 'perdu'; this.changed('perdu', { contactId: id }); return c; }

  // ---------- Passage de main ----------
  takeOver(id, reason = 'Repris par vous') { const c = this.contact(id); c.handoff = { reason, at: this.now().toISOString(), by: 'humain' }; this.changed('main_reprise', { contactId: id }); return c; }
  release(id) { const c = this.contact(id); c.handoff = null; this.changed('main_rendue', { contactId: id }); return c; }

  // ---------- Messages ----------
  messagesOf(id) { return this.state.messages.filter((m) => m.contactId === id); }
  pushMessage(c, dir, text, by, meta = {}) {
    const m = { id: uid('m'), contactId: c.id, dir, text, by, at: this.now().toISOString(), ...meta };
    this.state.messages.push(m);
    return m;
  }

  /** Message reçu sur WhatsApp. Met à jour le CRM, puis l'agent répond ou passe la main. */
  async handleInbound({ phone, name, text, at }) {
    let c = this.findByPhone(phone);
    const isNew = !c;
    if (!c) c = this.addContact({ name: name || '', phone, source: 'whatsapp' });
    if (!c.name && name) c.name = name;
    const now = at ? new Date(at) : this.now();
    const analysis = await this.ai.classify(text, { now, contact: c });
    this.pushMessage(c, 'in', text, 'client', { intent: analysis.intent });

    // Le contenu décide. Un simple « ok / merci » ne change pas la priorité.
    if (analysis.intent !== 'neutre' || isNew || c.lastIntent === 'nouveau') {
      c.lastInboundAt = now.toISOString();
      c.lastIntent = analysis.intent === 'neutre' && isNew ? 'nouveau' : analysis.intent;
      c.followUpsWithoutReply = 0;
      c.cooldownUntil = null;
    }
    c.lastSeenAt = now.toISOString();
    if (analysis.intent === 'promesse_datee' && analysis.date) c.promiseDate = isoDay(analysis.date);
    if (analysis.intent === 'pas_interesse') c.stage = 'perdu';
    if (analysis.intent === 'accord' && !['client'].includes(c.stage)) c.stage = 'gagne';
    if (['demande', 'negociation'].includes(analysis.intent) && c.stage === 'nouveau') c.stage = 'discussion';
    if (c.stage === 'perdu' && !['pas_interesse'].includes(analysis.intent)) c.stage = 'discussion';
    if (c.snoozedUntil && ['demande', 'accord', 'negociation', 'plainte', 'humain', 'promesse_datee'].includes(analysis.intent)) c.snoozedUntil = null;
    this.changed('message_recu', { contactId: c.id, intent: analysis.intent });

    const result = { contact: c, analysis, reply: null, handoff: false };
    if (c.handoff) { // un humain a la main : l'agent se tait, et la conversation revient en « à reprendre en main »
      if (c.handoff.answered) c.handoff = { ...c.handoff, answered: false };
      result.handoff = true; return result;
    }
    if (!this.state.settings.autoReply) return result;     // offre gratuite sans agent : Kola classe, l'humain répond

    const r = await this.ai.reply({ text, analysis, contact: { ...c, isNew }, business: this.state.business, now });
    if (r.quoteAmount && !c.quoteAmount) c.estimate = r.quoteAmount;
    if (r.handoff) {
      c.handoff = { reason: r.reason, at: now.toISOString(), by: 'agent' };
      result.handoff = true;
      this.changed('passage_de_main', { contactId: c.id, reason: r.reason });
      await this.notifyOwner(`Kola : ${c.name || '+' + c.phone} a besoin de vous (${r.reason}).\nMessage : « ${text.slice(0, 160)} »`);
    }
    if (r.text) { result.reply = await this.sendMessage(c.id, r.text, { by: 'agent' }); }
    if (r.sendPaymentLink && (c.quoteAmount || c.estimate)) {
      result.payment = await this.createPaymentLink(c.id, { amount: c.quoteAmount || c.estimate, operator: 'mtn', by: 'agent' });
    }
    if (r.notifyOwner) await this.notifyOwner(`Kola : ${c.name || '+' + c.phone} — ${r.notifyOwner}.`);
    return result;
  }

  /** Envoi d'un message (par l'humain, l'agent ou une relance). */
  async sendMessage(contactId, text, { by = 'humain' } = {}) {
    const c = this.contact(contactId); if (!c) throw new Error('Contact introuvable');
    const now = this.now();
    const sent = await this.whatsapp.send(c.phone, text);
    const m = this.pushMessage(c, 'out', text, by, { status: sent?.ok === false ? 'echec' : 'envoye', error: sent?.reason });
    if (sent?.ok === false) { this.changed('envoi_echoue', { contactId, reason: sent.reason }); return m; }
    const silentSince = !c.lastInboundAt || (c.lastOutboundAt && new Date(c.lastOutboundAt) > new Date(c.lastInboundAt));
    if (by !== 'agent') {
      if (silentSince && c.lastOutboundAt) c.followUpsWithoutReply = (c.followUpsWithoutReply || 0) + 1;
      // Un devis chiffré envoyé à la main devient le devis du contact.
      const amt = /(devis|total|montant|facture|proforma|offre|cout|coût)/i.test(text) ? parseAmount(text) : null;
      if (amt) { c.quoteAmount = amt; c.quoteSentAt = now.toISOString(); if (['nouveau', 'discussion'].includes(c.stage)) c.stage = 'devis'; c.followUpsWithoutReply = 0; }
      if (c.promiseDate && diffDays(now, c.promiseDate) >= 0) { c.promiseDate = null; c.lastIntent = 'relance'; }
      c.snoozedUntil = null; c.manualWake = null;
      c.cooldownUntil = isoDay(addDays(now, 3));
      if (c.handoff?.by === 'agent') c.handoff = { ...c.handoff, answered: true };
    }
    c.lastOutboundAt = now.toISOString();
    if (by === 'agent' && c.lastIntent === 'nouveau') c.lastIntent = 'demande';
    this.changed('message_envoye', { contactId, by });
    return m;
  }

  async notifyOwner(text) {
    const p = this.state.business.ownerPhone;
    this.changed('notification', { text });
    if (p) await this.whatsapp.send(normalizePhone(p), text);
  }

  // ---------- Paiements ----------
  async createPaymentLink(contactId, { amount, operator = 'mtn', dueDate, by = 'humain' } = {}) {
    const c = this.contact(contactId);
    this.payments.merchant = { mtnNumber: this.state.business.mtnNumber, orangeNumber: this.state.business.orangeNumber };
    const link = await this.payments.createLink({ amount: Number(amount), operator, contactId, label: c.company || c.name });
    if (this.state.settings.appUrl && link.url.startsWith('/')) link.url = this.state.settings.appUrl.replace(/\/$/, '') + link.url;
    this.state.payments.push(link);
    c.paymentDue = { amount: Number(amount), dueDate: dueDate || isoDay(this.now()), status: 'en_attente', linkId: link.id };
    if (c.stage !== 'client') c.stage = 'gagne';
    await this.sendMessage(contactId, paymentMessage(link, this.state.business), { by });
    c.cooldownUntil = isoDay(addDays(this.now(), dueDate ? 0 : 2));
    this.changed('lien_paiement', { contactId, amount, operator });
    return link;
  }
  async confirmPayment(linkId) {
    const link = this.state.payments.find((p) => p.id === linkId); if (!link) throw new Error('Paiement introuvable');
    link.status = 'paye'; link.paidAt = this.now().toISOString();
    const c = this.contact(link.contactId);
    if (c) {
      c.paymentDue = null; c.stage = 'client'; c.quoteAmount = null; c.quoteSentAt = null; c.promiseDate = null; c.lastIntent = 'client';
      c.paidTotal = (c.paidTotal || 0) + link.amount;
      await this.sendMessage(c.id, `Paiement de ${formatFCFA(link.amount)} bien reçu (réf. ${link.ref}). Merci pour votre confiance !`, { by: 'agent' });
    }
    this.changed('paiement_recu', { contactId: link.contactId, amount: link.amount });
    return link;
  }

  // ---------- Moteur & briefing ----------
  threshold() {
    const quotes = this.state.contacts.map((c) => c.quoteAmount || c.paidTotal).filter(Boolean);
    return bigQuoteThreshold(quotes, this.state.settings);
  }
  board(now = this.now()) {
    const threshold = this.threshold().value;
    return this.state.contacts.map((c) => ({ contact: c, wake: computeWake(c, now, { threshold }) }));
  }
  briefing(now = this.now()) {
    const rows = this.board(now);
    const due = rows.filter((r) => r.wake && r.wake.due && !r.contact.handoff).sort(compareWake)
      .map((r) => ({ ...r, suggestion: suggestFollowUp(r.contact, r.wake, this.state.business) }));
    const handoffs = rows.filter((r) => r.contact.handoff && !r.contact.handoff.answered);
    const upcoming = rows.filter((r) => r.wake && !r.wake.due && !r.contact.handoff).sort((a, b) => a.wake.wakeDate - b.wake.wakeDate);
    const moneyAtStake = due.reduce((s, r) => s + (r.wake.amount || r.contact.estimate || 0), 0);
    return { date: startOfDay(now), due, handoffs, upcoming, moneyAtStake, text: this.briefingText({ due, handoffs, moneyAtStake, now }) };
  }
  briefingText({ due, handoffs, moneyAtStake, now }) {
    const b = this.state.business;
    const lines = [`Bonjour${b.ownerName ? ' ' + b.ownerName : ''} ! Vos relances du ${formatDay(now)} :`];
    if (!due.length) lines.push('Aucune relance aujourd\u2019hui. Belle journée !');
    else {
      lines.push(`${due.length} relance${due.length > 1 ? 's' : ''}${moneyAtStake ? `, ${formatFCFA(moneyAtStake)} en jeu` : ''}.`);
      due.slice(0, 5).forEach((r, i) => lines.push(`${i + 1}. ${r.contact.name || '+' + r.contact.phone}${r.contact.company ? ' (' + r.contact.company + ')' : ''} : ${r.wake.reason}`));
      if (due.length > 5) lines.push(`… et ${due.length - 5} autre${due.length - 5 > 1 ? 's' : ''}.`);
    }
    if (handoffs.length) lines.push(`${handoffs.length} conversation${handoffs.length > 1 ? 's' : ''} à reprendre en main.`);
    if (this.state.settings.appUrl) lines.push(`Ouvrir Kola : ${this.state.settings.appUrl}`);
    return lines.join('\n');
  }
  /** Relance proposée → envoyée (offre gratuite : un clic ; offre Pro : automatique). */
  async sendFollowUp(contactId, text) {
    const r = this.board().find((x) => x.contact.id === contactId);
    const msg = text || suggestFollowUp(r.contact, r.wake, this.state.business);
    return this.sendMessage(contactId, msg, { by: 'relance' });
  }
  /** À appeler chaque minute : briefing du matin + relances automatiques (si activées). */
  async tick(now = this.now()) {
    const s = this.state.settings; const done = [];
    if (now.getHours() >= s.briefingHour && s.lastBriefingDay !== isoDay(now)) {
      s.lastBriefingDay = isoDay(now);
      const b = this.briefing(now);
      await this.notifyOwner(b.text);
      done.push('briefing');
    }
    if (s.autoFollowUp) {
      for (const r of this.briefing(now).due) {
        if ([1, 3, 4, 5, 6].includes(r.wake.level)) { await this.sendFollowUp(r.contact.id, r.suggestion); done.push('relance:' + r.contact.id); }
      }
    }
    return done;
  }
  stats() {
    const cs = this.state.contacts;
    const pay = this.state.payments;
    return {
      contacts: cs.length,
      pipeline: cs.filter((c) => ['devis', 'gagne'].includes(c.stage)).reduce((s, c) => s + (c.paymentDue?.amount || c.quoteAmount || 0), 0),
      encaisse: pay.filter((p) => p.status === 'paye').reduce((s, p) => s + p.amount, 0),
      enAttente: pay.filter((p) => p.status !== 'paye').reduce((s, p) => s + p.amount, 0),
      autoShare: (() => { const out = this.state.messages.filter((m) => m.dir === 'out'); return out.length ? Math.round(100 * out.filter((m) => m.by === 'agent').length / out.length) : 0; })(),
    };
  }
}
export { LEVELS, OPERATORS, classifyMessage, computeWake, formatFCFA, formatDay, isoDay, addDays };
