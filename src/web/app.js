// Kola — application mobile. Accueil = relances du jour. Onglets : Aujourd'hui, Clients, Réglages.
// Même code en démo (cœur Kola dans le navigateur) et avec le serveur (WhatsApp réel).
import { diffDays, isoDay } from './core/dates.js';

const MODE = document.querySelector('meta[name="kola-mode"]')?.content || 'demo';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WEEK = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dShort = (d) => { d = new Date(d); return `${d.getDate()} ${MO[d.getMonth()]}`; };
const dLong = (d) => { d = new Date(d); const s = `${WEEK[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`; return s[0].toUpperCase() + s.slice(1); };
const hhmm = (d) => new Date(d).toTimeString().slice(0, 5);
const money = (n) => (n == null ? '' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'));
const I = {
  today: '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  trend: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
};
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const SCENARIOS = [
  ['Demande de prix', 'Bonjour, c\u2019est combien le sac de ciment ?'],
  ['Promesse datée', 'Merci, je vous rappelle lundi pour confirmer.'],
  ['Je vais revenir', 'D\u2019accord, je vais vous revenir.'],
  ['Accepte', 'C\u2019est bon pour moi, on valide.'],
  ['Négocie', 'C\u2019est trop cher, faites un effort.'],
  ['Veut un humain', 'Je préfère parler au responsable.'],
  ['Réclamation', 'Toujours pas livré, je suis déçu.'],
];

let api, S = null;
const ui = { tab: 'aujourdhui', page: null, sheet: null, msgs: [], q: '', draft: '', testerId: null, testerMsgs: [], busy: false };

const C = (id) => S.contacts.find((c) => c.id === id);
const nameOf = (c) => esc(c.name || '+' + c.phone);
const initials = (c) => (c.name || '?').replace(/^(M\.|Mme|Mlle|Dr)\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const amountOf = (c) => c.paymentDue?.amount || c.quoteAmount || c.estimate || null;
const waiting = (c) => c.handoff && !c.handoff.answered;
function shortWhy(c) {
  const w = c.wake; if (!w) return S.stages[c.stage] || '';
  switch (w.key) {
    case 'promesse': return c.paymentDue ? `Paiement prévu le ${dShort(c.paymentDue.dueDate)}` : `A promis pour le ${dShort(w.wakeDate)}`;
    case 'attend': return w.contract ? `Contrat fini le ${dShort(c.contractEnd)}` : 'Attend votre réponse';
    case 'devis': return `Devis sans réponse · ${Math.max(1, diffDays(S.now, c.quoteSentAt || w.lastContact))} j`;
    case 'reviendra': return 'Devait revenir vers vous';
    case 'gros_devis': return 'Gros devis, relance en douceur';
    case 'disparu': return 'Sans nouvelles';
    default: return w.reason;
  }
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }
async function refresh() {
  S = await api.state();
  if (!ui.testerId && S.briefing.due[0]) ui.testerId = S.briefing.due[0].id;
  if (ui.page?.type === 'contact') ui.msgs = await api.messages(ui.page.id);
  if (ui.testerId) ui.testerMsgs = await api.messages(ui.testerId);
  render();
}
async function act(fn, ok) {
  if (ui.busy) return; ui.busy = true;
  try { await fn(); await refresh(); if (ok) toast(ok); } catch (e) { toast(e.message || 'Erreur'); } finally { ui.busy = false; }
}

// ---------------- Rendu ----------------
function render() {
  const views = { aujourdhui: vToday, clients: vClients, reglages: vSettings };
  const sc = $('#screen'); const keep = sc.scrollTop;
  sc.innerHTML = (views[ui.tab] || vToday)();
  sc.scrollTop = keep;
  const badge = S.briefing.due.length + S.briefing.handoffs.length;
  $('#tabbar').innerHTML = [['aujourdhui', 'today', 'Aujourd’hui', badge], ['clients', 'users', 'Clients', 0], ['reglages', 'gear', 'Réglages', 0]]
    .map(([k, i, l, n]) => `<a href="#${k}" class="${ui.tab === k ? 'on' : ''}">${ico(i)}${l}${n ? `<span class="badge">${n}</span>` : ''}</a>`).join('');
  renderLayer();
  renderTester();
}

function vToday() {
  const due = S.briefing.due.map((d) => C(d.id)).filter(Boolean);
  const hand = S.briefing.handoffs.map(C).filter(Boolean);
  return `<header class="top"><div><div class="date">${esc(dLong(S.now))}</div><h1>${due.length ? `${due.length} à relancer` : 'Tout est à jour'}</h1></div></header>
    ${S.briefing.moneyAtStake ? `<div class="stake"><span class="num">${money(S.briefing.moneyAtStake)} F</span> en jeu aujourd’hui</div>` : ''}
    ${hand.length ? `<button class="alert" data-act="open" data-id="${hand[0].id}">${ico('hand')}<span>${hand.length > 1 ? `${hand.length} clients attendent` : `${nameOf(hand[0])} attend`} votre réponse</span>${ico('chev')}</button>` : ''}
    ${due.length ? `<div class="cards">${due.map((c) => `<div class="card" data-act="open" data-id="${c.id}">
        <span class="av ${c.wake?.temp || ''}">${esc(initials(c))}</span><div class="nm">${nameOf(c)}</div>
        <div class="amt num">${amountOf(c) ? money(amountOf(c)) + ' F' : ''}</div><div class="why">${esc(shortWhy(c))}</div>
        <button class="btn go" data-act="quick" data-id="${c.id}">${ico('send')}Relancer</button></div>`).join('')}</div>`
    : `<div class="done"><span class="ring">${ico('check')}</span><b>Personne à relancer</b><span>Kola vous prévient dès qu’un client doit être relancé.</span></div>`}`;
}

function vClients() {
  const q = ui.q.toLowerCase();
  const list = S.contacts.filter((c) => c.stage !== 'perdu' && (!q || `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.wake ? new Date(a.wake.wakeDate) : Infinity) - (b.wake ? new Date(b.wake.wakeDate) : Infinity));
  return `<header class="top"><h1>Clients</h1><button class="iconbtn r" data-act="sheet" data-k="new" aria-label="Ajouter un client">${ico('plus')}</button></header>
    <label class="search">${ico('search')}<input id="q" type="search" placeholder="Rechercher" value="${esc(ui.q)}" aria-label="Rechercher un client"></label>
    <div class="rows">${list.map((c) => `<button class="rowi" data-act="open" data-id="${c.id}"><span class="av ${c.wake?.temp || ''}">${esc(initials(c))}</span>
      <span class="mid"><b>${nameOf(c)}</b><span>${esc(c.company || S.stages[c.stage] || '')}</span></span>
      <span class="end ${c.wake?.due ? 'due' : ''}">${waiting(c) ? 'Vous attend' : c.wake ? (c.wake.due ? 'Aujourd’hui' : dShort(c.wake.wakeDate)) : ''}</span></button>`).join('') || '<div class="done"><b>Aucun client</b></div>'}</div>`;
}

function vSettings() {
  const s = S.settings, b = S.business;
  const set = (k, icn, l, v) => `<button class="set" data-act="sheet" data-k="${k}">${ico(icn)}<span class="l">${l}</span><span class="v">${v ?? ''}</span>${ico('chev')}</button>`;
  const sw = (k, icn, l) => `<label class="set">${ico(icn)}<span class="l">${l}</span><input class="switch" type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`;
  const paid = S.payments.filter((p) => p.status !== 'paye').length;
  return `<header class="top"><h1>Réglages</h1></header>
    <div class="group">Entreprise</div>
    <div class="rows" style="margin-bottom:0">${set('business', 'user', 'Profil', esc(b.name))}${set('catalog', 'box', 'Catalogue', (b.catalog || []).length + ' articles')}${set('payments', 'wallet', 'Paiements', paid ? paid + ' en attente' : '')}</div>
    <div class="group">Kola</div>
    <div class="rows" style="margin-bottom:0">${sw('autoReply', 'bot', 'L’agent répond')}${sw('autoFollowUp', 'send', 'Relances automatiques')}${set('briefing', 'clock', 'Message du matin', s.briefingHour + ' h')}${set('threshold', 'trend', 'Seuil gros devis', money(S.threshold.value) + ' F')}</div>
    <div class="foot">L’agent répond aux questions simples et vous passe la main quand un client négocie, se plaint ou demande quelqu’un.</div>
    <div class="group">${S.mode === 'demo' ? 'Démo' : 'WhatsApp'}</div>
    <div class="rows">${S.mode === 'demo' ? `${set('tester', 'chat', 'Écrire comme un client', '')}<button class="set" data-act="advance" data-days="1">${ico('clock')}<span class="l">Passer au jour suivant</span><span class="v">${dShort(S.now)}</span></button><button class="set" data-act="reset">${ico('back')}<span class="l">Remettre la démo à zéro</span></button>`
      : set('whatsapp', 'chat', 'Connexion WhatsApp', { connecte: 'Connecté', qr: 'QR à scanner' }[S.whatsapp?.state] || 'Hors ligne')}</div>`;
}

// ---------------- Écrans poussés et feuilles ----------------
function renderLayer() {
  const L = $('#layer');
  if (!ui.page && !ui.sheet) { L.hidden = true; L.innerHTML = ''; return; }
  L.hidden = false;
  let html = ui.page?.type === 'contact' ? pageContact(C(ui.page.id)) : '';
  if (ui.sheet) html += `<div class="sheetwrap" data-act="closeSheet"><div class="sheet" role="dialog"><div class="grab"></div>${sheet(ui.sheet)}</div></div>`;
  L.innerHTML = html;
  const th = L.querySelector('.thread'); if (th) th.scrollTop = th.scrollHeight;
}
function pageContact(c) {
  if (!c) { ui.page = null; return ''; }
  const w = c.wake; const sug = S.briefing.due.find((x) => x.id === c.id)?.suggestion;
  return `<div class="page"><div class="bar"><button class="back" data-act="back">${ico('back')}Retour</button><button class="r" data-act="sheet" data-k="edit">Modifier</button></div>
    <div class="pagebody">
      <div class="who"><span class="av ${w?.temp || ''}">${esc(initials(c))}</span><h2>${nameOf(c)}</h2><div class="sub">${c.company ? esc(c.company) + ' · ' : ''}+${esc(c.phone)}</div></div>
      <div class="status"><span class="dot ${w?.temp || ''}"></span><div>${waiting(c) ? `Vous attend<small>${esc(c.handoff.reason)}</small>` : w ? `${w.due ? 'À relancer aujourd’hui' : 'Relance le ' + dShort(w.wakeDate)}<small>${esc(w.reason)}</small>` : 'Rien à relancer'}${amountOf(c) ? `<small class="num" style="color:var(--t1);margin-top:4px">${money(amountOf(c))} F</small>` : ''}</div></div>
      <div class="quick"><button data-act="sheet" data-k="pay">${ico('wallet')}Paiement</button>
        ${c.handoff ? `<button data-act="release" data-id="${c.id}">${ico('bot')}Rendre à l’agent</button>` : `<button data-act="takeover" data-id="${c.id}">${ico('hand')}Reprendre</button>`}
        <button data-act="snooze" data-id="${c.id}">${ico('clock')}Dans 7 jours</button></div>
      <div class="thread">${ui.msgs.map((m) => `<div class="msg ${m.dir}">${esc(m.text)}<span class="meta">${m.dir === 'out' ? ({ agent: 'Agent · ', relance: 'Relance · ', humain: '' }[m.by] || '') : ''}${dShort(m.at)} ${hhmm(m.at)}</span></div>`).join('') || '<div class="msg sys">Aucun message</div>'}</div>
    </div>
    ${sug && !ui.draft ? `<button class="suggest" data-act="useSug" data-id="${c.id}"><b>Relance proposée</b> · ${esc(sug.slice(0, 90))}…</button>` : ''}
    <form class="composer" id="composer"><textarea id="draft" rows="1" placeholder="Message" aria-label="Message">${esc(ui.draft)}</textarea><button class="send" aria-label="Envoyer">${ico('send')}</button></form></div>`;
}
function sheet(k) {
  const b = S.business, s = S.settings, c = ui.page?.type === 'contact' ? C(ui.page.id) : null;
  switch (k) {
    case 'pay': return `<h3>Lien de paiement</h3><form id="payForm"><label class="field">Montant (F)<input class="big-input num" name="amount" inputmode="numeric" value="${esc(c?.paymentDue?.amount || c?.quoteAmount || c?.estimate || '')}" required></label>
      <div class="seg"><label><input type="radio" name="operator" value="mtn" checked>MTN MoMo</label><label><input type="radio" name="operator" value="orange">Orange Money</label></div>
      <button class="btn">${ico('send')}Envoyer le lien</button></form>`;
    case 'edit': return `<h3>Modifier</h3><form id="editForm">
      <label class="field">Nom<input name="name" value="${esc(c.name)}"></label><label class="field">Entreprise<input name="company" value="${esc(c.company)}"></label>
      <label class="field">Téléphone<input name="phone" inputmode="tel" value="${esc(c.phone)}"></label>
      <label class="field">Montant du devis (F)<input name="quoteAmount" inputmode="numeric" value="${esc(c.quoteAmount || '')}"></label>
      <label class="field">A promis de revenir le<input name="promiseDate" type="date" value="${esc(c.promiseDate || '')}"></label>
      <label class="field">Fin de contrat<input name="contractEnd" type="date" value="${esc(c.contractEnd || '')}"></label>
      <label class="field">Notes<textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
      <div class="stack"><button class="btn">Enregistrer</button><button type="button" class="btn danger" data-act="lost" data-id="${c.id}">Affaire perdue</button></div></form>`;
    case 'new': return `<h3>Nouveau client</h3><form id="newForm"><label class="field">Nom<input name="name" required></label><label class="field">Téléphone WhatsApp<input name="phone" inputmode="tel" placeholder="6XX XX XX XX" required></label>
      <label class="field">Montant du devis (F)<input name="quoteAmount" inputmode="numeric"></label><button class="btn">Ajouter</button></form>`;
    case 'business': return `<h3>Profil</h3><form id="bizForm"><label class="field">Entreprise<input name="name" value="${esc(b.name)}"></label><label class="field">Votre prénom<input name="ownerName" value="${esc(b.ownerName)}"></label>
      <label class="field">Votre WhatsApp<input name="ownerPhone" inputmode="tel" value="${esc(b.ownerPhone)}"></label><label class="field">Adresse<input name="address" value="${esc(b.address)}"></label>
      <label class="field">Horaires<input name="hours" value="${esc(b.hours)}"></label><label class="field">Numéro MTN MoMo<input name="mtnNumber" value="${esc(b.mtnNumber)}"></label>
      <label class="field">Numéro Orange Money<input name="orangeNumber" value="${esc(b.orangeNumber)}"></label><button class="btn">Enregistrer</button></form>`;
    case 'catalog': return `<h3>Catalogue</h3><form id="catForm"><label class="field">Un article par ligne : nom ; prix ; unité<textarea name="catalog" rows="7">${esc((b.catalog || []).map((i) => `${i.name} ; ${i.price}${i.unit ? ' ; ' + i.unit : ''}`).join('\n'))}</textarea></label><button class="btn">Enregistrer</button></form>`;
    case 'briefing': { const n = S.log.find((l) => l.kind === 'notification' && l.text.startsWith('Bonjour')); return `<h3>Message du matin</h3>
      <div class="bubble"><div class="msg">${esc(n ? n.text : S.briefing.text)}<span class="meta">${String(s.briefingHour).padStart(2, '0')}:00</span></div></div>
      <form id="hourForm" style="margin-top:16px"><label class="field">Heure d’envoi<select name="h">${[5, 6, 7, 8, 9].map((h) => `<option value="${h}" ${s.briefingHour === h ? 'selected' : ''}>${h} h</option>`).join('')}</select></label><button class="btn">Enregistrer</button></form>`; }
    case 'threshold': { const t = S.threshold; return `<h3>Seuil gros devis</h3><p style="color:var(--t2);margin:0 0 16px">Au-dessus, Kola attend 30 jours avant de relancer. ${t.source === 'auto' ? `Calculé sur vos ${t.sample} devis.` : ''}</p>
      <form id="thForm"><label class="field">Montant (F)<input class="big-input num" name="v" inputmode="numeric" value="${s.manualThreshold || t.value}"></label><div class="stack"><button class="btn">Enregistrer</button><button type="button" class="btn ghost" data-act="autoTh">Laisser Kola calculer</button></div></form>`; }
    case 'payments': return `<h3>Paiements</h3>${S.payments.length ? `<div class="rows" style="margin:0">${S.payments.map((p) => { const pc = C(p.contactId); return `<div class="rowi" style="cursor:default"><span class="mid"><b>${pc ? nameOf(pc) : '—'}</b><span>${p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo'} · ${esc(p.ref)}</span></span>
        <span class="end"><span class="num" style="color:var(--t1);display:block">${money(p.amount)} F</span>${p.status === 'paye' ? 'Reçu' : `<button class="btn soft" style="height:32px;font-size:13px;margin-top:4px;padding:0 10px" data-act="confirmPay" data-pid="${esc(p.id)}">Reçu ?</button>`}</span></div>`; }).join('')}</div>` : '<p style="color:var(--t2)">Aucun lien envoyé. Créez-en un depuis la fiche d’un client.</p>'}`;
    case 'tester': return `<h3>Écrire comme un client</h3>${testerBody()}`;
    case 'whatsapp': { const w = S.whatsapp || {}; return `<h3>Connexion WhatsApp</h3>${w.state === 'qr' && w.qrDataUrl ? `<div style="display:grid;place-items:center"><img alt="QR WhatsApp" src="${esc(w.qrDataUrl)}" style="width:240px;height:240px;border-radius:16px;background:#fff;padding:8px"></div><p style="color:var(--t2)">Sur le téléphone de la PME : WhatsApp, Appareils connectés, Connecter un appareil, puis scannez.</p>` : `<p style="color:var(--t2)">${w.state === 'connecte' ? `Connecté via ${esc(w.driver)}${w.me ? ' sur le +' + esc(w.me) : ''}.` : `État : ${esc(w.state || 'arrêté')}. Regardez le terminal du serveur.`}</p>`}`; }
  }
  return '';
}

// ---------------- Volet client (démo) ----------------
function testerBody() {
  const c = ui.testerId && C(ui.testerId);
  return `<div class="th"><span class="av ${c?.wake?.temp || ''}">${c ? esc(initials(c)) : '?'}</span><div style="flex:1"><select id="testerSel" aria-label="Client">${S.contacts.map((x) => `<option value="${x.id}" ${ui.testerId === x.id ? 'selected' : ''}>${nameOf(x)}</option>`).join('')}<option value="" ${!c ? 'selected' : ''}>Nouveau prospect</option></select><small>vous écrivez à sa place</small></div></div>
    <div class="chat">${c ? ui.testerMsgs.map((m) => `<div class="msg ${m.dir === 'in' ? 'out' : ''}">${esc(m.text)}<span class="meta">${m.dir === 'out' ? ({ agent: 'Agent Kola · ', relance: 'Relance · ', humain: 'Vendeur · ' }[m.by] || '') : ''}${hhmm(m.at)}</span></div>`).join('') : '<div class="msg sys">Un nouveau numéro écrit pour la première fois</div>'}${waiting(c || {}) ? '<div class="msg sys">L’agent a passé la main au vendeur</div>' : ''}</div>
    <div class="chips">${SCENARIOS.map(([l], i) => `<button data-act="scen" data-i="${i}">${l}</button>`).join('')}</div>
    <form class="tform" id="clientForm"><input id="clientMsg" placeholder="Message du client" autocomplete="off" aria-label="Message du client"><button class="send" aria-label="Envoyer">${ico('send')}</button></form>`;
}
function renderTester() {
  const t = $('#tester');
  if (S.mode !== 'demo') { t.style.display = 'none'; return; }
  t.innerHTML = `<div class="label">Démo · côté client</div>${testerBody()}`;
  const ch = t.querySelector('.chat'); if (ch) ch.scrollTop = ch.scrollHeight;
}

// ---------------- Événements ----------------
async function openContact(id) { ui.page = { type: 'contact', id }; ui.draft = ''; ui.msgs = await api.messages(id); renderLayer(); }
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'closeSheet' && e.target !== el) return;
  const { act: a, id } = el.dataset;
  e.stopPropagation();
  switch (a) {
    case 'open': openContact(id); break;
    case 'back': ui.page = null; renderLayer(); break;
    case 'sheet': ui.sheet = el.dataset.k; renderLayer(); break;
    case 'closeSheet': ui.sheet = null; renderLayer(); break;
    case 'quick': { const c = C(id); act(() => api.followUp(id, S.briefing.due.find((x) => x.id === id)?.suggestion), `Relance envoyée à ${c.name}`); break; }
    case 'useSug': ui.draft = S.briefing.due.find((x) => x.id === id)?.suggestion || ''; renderLayer(); $('#draft')?.focus(); break;
    case 'takeover': act(() => api.takeover(id), 'Vous avez la main'); break;
    case 'release': act(() => api.release(id), 'L’agent reprend la conversation'); break;
    case 'snooze': act(() => api.snooze(id, 7), 'Relance dans 7 jours'); break;
    case 'lost': ui.sheet = null; ui.page = null; act(() => api.lost(id), 'Affaire marquée perdue'); break;
    case 'confirmPay': act(() => api.confirmPayment(el.dataset.pid), 'Paiement confirmé, reçu envoyé'); break;
    case 'autoTh': ui.sheet = null; act(() => api.updateSettings({ manualThreshold: null }), 'Seuil calculé par Kola'); break;
    case 'advance': act(() => api.advance(Number(el.dataset.days)), 'Jour suivant'); break;
    case 'reset': ui.testerId = null; ui.page = null; act(() => api.reset(), 'Démo remise à zéro'); break;
    case 'scen': { const inp = el.closest('.sheet, .tester').querySelector('#clientMsg'); inp.value = SCENARIOS[Number(el.dataset.i)][1]; inp.focus(); break; }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  if (e.target.id === 'draft') ui.draft = e.target.value;
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'testerSel') { ui.testerId = t.value || null; ui.testerMsgs = ui.testerId ? await api.messages(ui.testerId) : []; render(); }
  if (t.dataset.set) act(() => api.updateSettings({ [t.dataset.set]: t.checked }), t.checked ? 'Activé' : 'Désactivé');
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, data = Object.fromEntries(new FormData(f));
  const num = (v) => Number(String(v || '').replace(/\D/g, '')) || null;
  const close = () => { ui.sheet = null; };
  switch (f.id) {
    case 'composer': { const t = ui.draft.trim(); if (!t) return; const id = ui.page.id; ui.draft = ''; act(() => api.send(id, t), 'Envoyé'); break; }
    case 'clientForm': {
      const inp = f.querySelector('#clientMsg'); const text = inp.value.trim(); if (!text) return;
      const c = ui.testerId && C(ui.testerId);
      const phone = c ? c.phone : '2376' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
      act(async () => { const r = await api.inbound({ phone, name: c ? c.name : 'Nouveau prospect', text }); ui.testerId = r.contact.id; }); break;
    }
    case 'payForm': { const id = ui.page.id; close(); act(() => api.paymentLink(id, { amount: num(data.amount), operator: data.operator, dueDate: isoDay(S.now) }), 'Lien de paiement envoyé'); break; }
    case 'editForm': { const id = ui.page.id; close(); act(() => api.updateContact(id, { ...data, quoteAmount: num(data.quoteAmount) }), 'Enregistré'); break; }
    case 'newForm': close(); act(() => api.addContact({ ...data, quoteAmount: num(data.quoteAmount) }), 'Client ajouté'); break;
    case 'bizForm': close(); act(() => api.updateBusiness(data), 'Enregistré'); break;
    case 'catForm': { const catalog = String(data.catalog || '').split('\n').map((l) => l.split(';').map((x) => x.trim())).filter((p) => p[0] && num(p[1])).map(([name, price, unit]) => ({ name, price: num(price), unit: unit || '' })); close(); act(() => api.updateBusiness({ catalog }), 'Catalogue enregistré'); break; }
    case 'hourForm': close(); act(() => api.updateSettings({ briefingHour: Number(data.h) }), 'Enregistré'); break;
    case 'thForm': close(); act(() => api.updateSettings({ manualThreshold: num(data.v) }), 'Seuil enregistré'); break;
  }
});
const TABS = ['aujourdhui', 'clients', 'reglages'];
function route() { const h = (location.hash || '').slice(1); ui.tab = TABS.includes(h) ? h : 'aujourdhui'; ui.page = null; ui.sheet = null; if (S) { $('#screen').scrollTop = 0; render(); } }
window.addEventListener('hashchange', route);

(async () => {
  try {
    api = MODE === 'server' ? (await import('./backend-http.js')).createHttpBackend() : await (await import('./backend-local.js')).createLocalBackend();
    route(); await refresh();
    if (MODE === 'server') setInterval(() => { if (!ui.busy && !ui.sheet && !document.activeElement?.matches('input,textarea,select')) refresh().catch(() => {}); }, 4000);
  } catch (e) { $('#screen').innerHTML = `<div class="done"><b>Kola n’a pas pu démarrer</b><span>${esc(e.message)}</span></div>`; console.error(e); }
})();
