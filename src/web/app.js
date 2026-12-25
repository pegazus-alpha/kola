// Kola — tableau de bord. Même interface en démo (cœur dans le navigateur) et avec le serveur (WhatsApp réel).
import { formatFCFA } from './core/amounts.js';
import { formatDay, diffDays, addDays, isoDay } from './core/dates.js';

const MODE = document.querySelector('meta[name="kola-mode"]')?.content || 'demo';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WEEK = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const WK = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const longDate = (d) => { d = new Date(d); return `${WEEK[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const shortDate = (d) => { d = new Date(d); return `${d.getDate()} ${MO[d.getMonth()]}`; };
const hhmm = (d) => new Date(d).toTimeString().slice(0, 5);
const money = (n) => (n == null ? '' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'));

const I = {
  today: '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
};
const ico = (n, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

const SCENARIOS = [
  ['Demande de prix', 'Bonjour, c\u2019est combien le sac de ciment ?'],
  ['Promesse datée', 'Merci, je vous rappelle lundi pour confirmer.'],
  ['Je vais revenir', 'D\u2019accord, je vais vous revenir.'],
  ['Accepte', 'C\u2019est bon pour moi, on valide.'],
  ['Négocie', 'C\u2019est trop cher, faites un effort sur le prix.'],
  ['Veut un humain', 'Je préfère parler au responsable.'],
  ['Réclamation', 'Toujours pas livré depuis hier, je suis déçu.'],
  ['Pas intéressé', 'Non merci, on a déjà trouvé un fournisseur.'],
];

let api, S = null;
const ui = { view: 'aujourdhui', open: null, msgs: [], phoneId: null, phoneMsgs: [], phoneTab: 'client', filter: 'tous', q: '', drafts: {}, busy: false, wa7: false };

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
const contact = (id) => S.contacts.find((c) => c.id === id);
const title = (c) => esc(c.name || '+' + c.phone);
const amountOf = (c) => c.paymentDue?.amount || c.quoteAmount || c.estimate || null;
const initials = (c) => (c.name || '?').replace(/^(M\.|Mme|Mlle|Dr)\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const lastName = (c) => (c.name || '+' + c.phone).replace(/^(M\.|Mme|Mlle|Dr)\s+/i, '');

async function refresh() {
  S = await api.state();
  if (!ui.phoneId && S.briefing.due[0]) ui.phoneId = S.briefing.due[0].id;
  if (ui.open) ui.msgs = await api.messages(ui.open);
  if (ui.phoneId) ui.phoneMsgs = await api.messages(ui.phoneId);
  render();
}
async function act(fn, ok) {
  if (ui.busy) return; ui.busy = true;
  try { await fn(); if (ok) toast(ok); await refresh(); } catch (e) { toast(e.message || 'Erreur'); } finally { ui.busy = false; }
}

// ---------------- Coque ----------------
function render() {
  document.body.className = 'v-' + ui.view;
  $('#bizName').textContent = S.business.name || 'Mon entreprise';
  renderNav();
  const views = { aujourdhui: vToday, contacts: vContacts, paiements: vPayments, reglages: vSettings, tester: () => '' };
  $('#main').innerHTML = (views[ui.view] || vToday)();
  renderPhone();
  renderDrawer();
}
function renderNav() {
  const hand = S.briefing.handoffs.length, due = S.briefing.due.length;
  const items = [['aujourdhui', 'today', 'Aujourd’hui', due + hand || ''], ['contacts', 'users', 'Contacts', S.contacts.length], ['paiements', 'wallet', 'Paiements', ''], ['reglages', 'sliders', 'Réglages', ''], ['tester', 'chat', S.mode === 'demo' ? 'Tester comme un client' : 'WhatsApp', '', 'only-narrow']];
  $('#nav').innerHTML = items.map(([k, i, l, n, cls]) => `<a href="#${k}" class="${ui.view === k ? 'on' : ''} ${cls || ''}">${ico(i)}<span class="l">${l}</span>${n !== '' ? `<span class="count">${n}</span>` : ''}</a>`).join('');
  const w = S.whatsapp || {};
  const st = { connecte: ['ok', `WhatsApp connecté${w.me ? ' · +' + w.me : ''}`], qr: ['tiede', 'QR à scanner'], connexion: ['tiede', 'Connexion en cours'], reconnexion: ['tiede', 'Reconnexion en cours'], deconnecte: ['chaud', 'WhatsApp déconnecté'], demo: ['', 'Démo, aucun numéro relié'] }[w.state] || ['', 'WhatsApp arrêté'];
  $('#sideFoot').innerHTML = (S.mode === 'demo' ? `<div class="sim"><span class="lbl">Date simulée</span><div class="day">${esc(shortDate(S.now))}<span class="mono">${S.offset ? 'J+' + S.offset : 'aujourd’hui'}</span></div>
      <div class="row2"><button class="btn xs" data-act="advance" data-days="1">Jour suivant</button><button class="btn xs quiet" data-act="advance" data-days="7">+7 jours</button></div></div>` : '')
    + `<div class="status"><span class="dot ${st[0]}"></span>${esc(st[1])}</div>`;
}
const head = (h, sub, end = '') => `<header class="head"><div><h1>${h}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${end ? `<div class="end">${end}</div>` : ''}</header>`;
const stamp = (w) => w ? `<span class="stamp ${w.due ? 'due' : ''}">${ico('alarm')}${w.due ? (w.overdueDays ? `depuis ${w.overdueDays} j` : 'aujourd’hui') : esc(shortDate(w.wakeDate))}</span>` : '<span class="stamp">—</span>';

// ---------------- Aujourd'hui ----------------
function vToday() {
  const b = S.briefing, st = S.stats;
  const due = b.due.map((d) => ({ c: contact(d.id), sug: d.suggestion })).filter((x) => x.c);
  const hand = b.handoffs.map(contact).filter(Boolean);
  const notif = S.log.find((l) => l.kind === 'notification' && l.text.startsWith('Bonjour'));
  const msg = notif ? notif.text : b.text;
  return head(`${due.length ? `${due.length} relance${due.length > 1 ? 's' : ''} ce matin` : 'Rien à relancer ce matin'}`, esc(longDate(S.now)).replace(/^./, (c) => c.toUpperCase()) + ' · classées par Kola, la promesse datée d’abord')
  + `<section class="lead">
    <div class="figs">
      <div class="fig key"><div class="k">En jeu aujourd’hui</div><div class="v">${money(b.moneyAtStake)}<small>F</small></div><div class="n">devis et paiements des relances du jour</div></div>
      <div class="fig"><div class="k">À reprendre en main</div><div class="v">${hand.length}</div><div class="n">${hand.length ? 'l’agent attend votre réponse' : 'l’agent gère le reste'}</div></div>
      <div class="fig"><div class="k">Devis ouverts</div><div class="v">${money(st.pipeline)}<small>F</small></div><div class="n">tous contacts confondus</div></div>
      <div class="fig"><div class="k">Encaissé via Kola</div><div class="v">${money(st.encaisse)}<small>F</small></div><div class="n">${st.enAttente ? money(st.enAttente) + ' F en attente' : 'aucun lien en attente'}</div></div>
    </div>
    <div class="wa7 ${ui.wa7 ? 'open' : ''}"><div class="top"><span class="av"><svg viewBox="0 0 28 28"><path d="M14 5.5c-2.6 3-2.6 14 0 17" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg></span><b>Kola</b><span>sur le WhatsApp de ${esc(S.business.ownerName || 'gérant')}</span></div>
      <div class="bub">${esc(msg)}<span class="meta">${String(S.settings.briefingHour).padStart(2, '0')}:00</span></div>
      <button class="more" data-act="wa7">${ui.wa7 ? 'Réduire' : 'Lire le message en entier'}</button></div>
  </section>
  ${hand.length ? `<div class="sec"><h2>À reprendre en main</h2><span>L’agent s’est arrêté et ne répondra plus à ces clients sans vous</span></div>
    <div class="card list">${hand.map((c) => `<div class="item hand" data-act="open" data-id="${c.id}"><span class="dot chaud"></span>
      <div><div class="who">${title(c)}${c.company ? ` <span class="co">· ${esc(c.company)}</span>` : ''}</div><div class="why">${esc(c.handoff.reason)}</div></div>
      <span class="stamp due">${ico('user')}vous</span><div class="amt">${amountOf(c) ? money(amountOf(c)) + ' F' : ''}</div>
      <div class="acts"><button class="btn sm pri" data-act="open" data-id="${c.id}">Répondre</button></div></div>`).join('')}</div>` : ''}
  <div class="sec"><h2>À relancer aujourd’hui</h2><span>${S.settings.autoFollowUp ? 'Kola les envoie lui-même' : 'Le message proposé part en un clic'}</span></div>
  <div class="card list">${due.length ? due.map(({ c }) => itemRow(c)).join('') : '<div class="empty">Personne à relancer aujourd’hui</div>'}</div>
  ${frise()}`;
}
function itemRow(c) {
  const w = c.wake || {};
  const amt = amountOf(c);
  return `<div class="item" data-act="open" data-id="${c.id}"><span class="dot ${w.temp || ''}"></span>
    <div><div class="who">${title(c)}${c.company ? ` <span class="co">· ${esc(c.company)}</span>` : ''}<span class="lvl">${esc(w.label || '')}</span></div><div class="why">${esc(w.reason || '')}</div></div>
    ${stamp(w)}
    <div class="amt">${amt ? money(amt) + ' F' : ''}${amt && w.big ? '<small>gros devis</small>' : c.paymentDue ? '<small>à encaisser</small>' : ''}</div>
    <div class="acts"><button class="btn sm" data-act="quick" data-id="${c.id}">${ico('send')}Relancer</button></div></div>`;
}
function frise() {
  const now = new Date(S.now);
  const byDay = new Map(); const later = [];
  for (const c of S.contacts) {
    if (!c.wake || c.wake.due || (c.handoff && !c.handoff.answered)) continue;
    const n = diffDays(c.wake.wakeDate, now);
    if (n > 14) { later.push(c); continue; }
    if (!byDay.has(n)) byDay.set(n, []);
    byDay.get(n).push(c);
  }
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const row = (label, sub, list) => `<div class="lg"><div class="lgd"><b>${label}</b><span class="mono">${sub}</span></div>
    <div class="lgc">${list.sort((a, b) => a.wake.level - b.wake.level).map((c) => `<button class="tag" data-act="open" data-id="${c.id}"><span class="dot ${c.wake.temp}"></span><b>${esc(lastName(c))}</b><span>${esc(c.wake.reason)}</span></button>`).join('')}</div></div>`;
  return `<div class="sec"><h2>Prochains réveils</h2><span>Kola remet chaque contact en haut de la liste le jour venu</span></div>
  <div class="card ledger">${days.length || later.length ? days.map((n) => { const d = addDays(now, n); return row(n === 1 ? 'Demain' : WEEK[d.getDay()].replace(/^./, (x) => x.toUpperCase()), shortDate(d), byDay.get(n)); }).join('')
    + (later.length ? row('Plus tard', 'au-delà de 14 j', later) : '') : '<div class="empty">Aucun réveil prévu dans les deux semaines</div>'}</div>`;
}

// ---------------- Contacts ----------------
function vContacts() {
  const f = ui.filter, q = ui.q.toLowerCase();
  const filters = [['tous', 'Tous'], ['discussion', 'En discussion'], ['devis', 'Devis'], ['gagne', 'Gagnés'], ['client', 'Clients'], ['perdu', 'Perdus']];
  const list = S.contacts.filter((c) => (f === 'tous' || c.stage === f || (f === 'discussion' && c.stage === 'nouveau')) && (!q || `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.wake ? new Date(a.wake.wakeDate) : Infinity) - (b.wake ? new Date(b.wake.wakeDate) : Infinity));
  return head('Contacts', `${S.contacts.length} contacts · ${money(S.stats.pipeline)} F en devis ouverts`, `<button class="btn pri sm" data-act="new">${ico('plus')}Ajouter</button>`)
    + `<div class="tools"><label class="search">${ico('search')}<input id="q" type="search" placeholder="Rechercher" value="${esc(ui.q)}" aria-label="Rechercher un contact"></label>
      <div class="seg">${filters.map(([k, l]) => `<button data-act="filter" data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    ${ui.adding ? newContactForm() : ''}
    <div class="card"><table class="stack"><thead><tr><th>Contact</th><th>Étape</th><th class="n">Montant</th><th>Réveil</th><th>Pourquoi</th></tr></thead><tbody>
    ${list.map((c) => `<tr class="click" data-act="open" data-id="${c.id}"><td data-l="Contact"><span class="dot ${c.wake?.temp || ''}" style="margin-right:8px"></span>${title(c)}${c.company ? `<span class="co" style="padding-left:16px">${esc(c.company)}</span>` : ''}</td>
      <td data-l="Étape">${c.handoff && !c.handoff.answered ? '<span class="pill chaud">À reprendre</span>' : `<span class="pill">${esc(S.stages[c.stage] || c.stage)}</span>`}</td><td class="n" data-l="Montant">${amountOf(c) ? money(amountOf(c)) + ' F' : ''}</td>
      <td data-l="Réveil">${stamp(c.wake)}</td><td class="t2" data-l="Pourquoi" style="font-size:13px">${esc(c.wake?.reason || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="t3">Aucun contact.</td></tr>'}
    </tbody></table></div>`;
}
function newContactForm() {
  return `<form class="card form" id="newForm"><h3>Nouveau contact</h3><p class="help">Pour un prospect rencontré en visite ou par téléphone. Ceux qui écrivent sur WhatsApp sont ajoutés seuls.</p>
    <div class="grid2"><label class="f">Nom<input name="name" required></label><label class="f">Téléphone WhatsApp<input name="phone" inputmode="tel" placeholder="6XX XX XX XX" required></label>
    <label class="f">Entreprise<input name="company"></label><label class="f">Montant du devis (F)<input name="quoteAmount" inputmode="numeric"></label>
    <label class="f full">Notes<textarea name="notes" rows="2"></textarea></label></div>
    <div class="acts"><button class="btn pri">Enregistrer</button><button type="button" class="btn quiet" data-act="cancelNew">Annuler</button></div></form>`;
}

// ---------------- Paiements ----------------
function vPayments() {
  const st = S.stats;
  return head('Paiements', 'Liens MTN MoMo et Orange Money envoyés aux clients')
    + `<div class="figs" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:16px"><div class="fig key"><div class="k">Encaissé</div><div class="v">${money(st.encaisse)}<small>F</small></div></div><div class="fig"><div class="k">En attente</div><div class="v">${money(st.enAttente)}<small>F</small></div></div><div class="fig"><div class="k">Liens envoyés</div><div class="v">${S.payments.length}</div></div></div>
    <div class="card"><table class="stack"><thead><tr><th>Client</th><th class="n">Montant</th><th>Moyen</th><th>Référence</th><th>Statut</th></tr></thead><tbody>
    ${S.payments.map((p) => { const c = contact(p.contactId); return `<tr><td data-l="Client">${c ? title(c) : '—'}</td><td class="n" data-l="Montant">${money(p.amount)} F</td><td data-l="Moyen">${p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo'}</td><td class="mono t2" data-l="Référence" style="font-size:12px">${esc(p.ref)}</td>
      <td data-l="Statut">${p.status === 'paye' ? '<span class="pill ok">Reçu</span>' : `<button class="btn xs" data-act="confirmPay" data-pid="${esc(p.id)}">Confirmer la réception</button>`}</td></tr>`; }).join('') || '<tr><td colspan="5"><div class="empty">Aucun lien pour l’instant. Créez-en un depuis la fiche d’un contact, ou laissez l’agent l’envoyer quand un client accepte.</div></td></tr>'}
    </tbody></table></div>
    <p class="t3" style="font-size:13px;margin-top:12px">Sans agrégateur de paiement branché, vous confirmez vous-même la réception ; le client reçoit alors son reçu sur WhatsApp.</p>`;
}

// ---------------- Réglages ----------------
function vSettings() {
  const b = S.business, s = S.settings, t = S.threshold;
  const catalog = (b.catalog || []).map((i) => `${i.name} ; ${i.price}${i.unit ? ' ; ' + i.unit : ''}`).join('\n');
  return head('Réglages', 'Ce que l’agent sait de votre entreprise, et comment Kola relance')
  + `<form class="card form" id="bizForm"><h3>Entreprise</h3><p class="help">L’agent s’en sert pour répondre aux questions simples.</p><div class="grid2">
    <label class="f">Nom de l’entreprise<input name="name" value="${esc(b.name)}"></label>
    <label class="f">Prénom du gérant<input name="ownerName" value="${esc(b.ownerName)}"></label>
    <label class="f">WhatsApp du gérant<input name="ownerPhone" inputmode="tel" value="${esc(b.ownerPhone)}" placeholder="reçoit le briefing et les alertes"></label>
    <label class="f">Heure du briefing<select name="briefingHour">${[5, 6, 7, 8, 9].map((h) => `<option value="${h}" ${s.briefingHour === h ? 'selected' : ''}>${h} h</option>`).join('')}</select></label>
    <label class="f">Adresse<input name="address" value="${esc(b.address)}"></label>
    <label class="f">Horaires<input name="hours" value="${esc(b.hours)}"></label>
    <label class="f">Numéro marchand MTN MoMo<input name="mtnNumber" value="${esc(b.mtnNumber)}"></label>
    <label class="f">Numéro marchand Orange Money<input name="orangeNumber" value="${esc(b.orangeNumber)}"></label>
    <label class="f full">Catalogue, un article par ligne : nom ; prix ; unité<textarea name="catalog" rows="5" class="mono">${esc(catalog)}</textarea></label></div>
    <div class="acts"><button class="btn pri">Enregistrer</button></div></form>
  <div class="card form"><h3>Agent et relances</h3><p class="help">L’agent retire le travail répétitif et vous laisse les échanges qui comptent.</p>
    <label class="sw"><input type="checkbox" data-set="autoReply" ${s.autoReply ? 'checked' : ''}><div><b>L’agent répond aux clients</b><span>Prix, horaires, adresse, promesses notées. Il passe la main dès qu’un client négocie, se plaint ou demande quelqu’un.</span></div></label>
    <label class="sw"><input type="checkbox" data-set="autoFollowUp" ${s.autoFollowUp ? 'checked' : ''}><div><b>Relances envoyées automatiquement</b><span>Prévu pour l’offre payante, sur l’API officielle WhatsApp. Avec Baileys ou whatsapp-web.js, des envois en nombre exposent le numéro à un blocage.</span></div></label></div>
  <div class="card form"><h3>Seuil des gros devis</h3><p class="help">Au-dessus, Kola relance avec discrétion, 30 jours minimum. ${t.source === 'auto' ? `Calculé sur vos ${t.sample} devis : ${t.multiplier} × le devis médian de ${money(t.median)} F.` : t.source === 'manuel' ? 'Montant fixé par vous.' : 'Valeur par défaut en attendant 3 devis.'}</p>
    <div class="big">${money(t.value)} F</div>
    <div class="grid2"><label class="f">Multiplicateur<select data-set="thresholdMultiplier">${[1.5, 2, 3, 4].map((m) => `<option value="${m}" ${Number(s.thresholdMultiplier) === m ? 'selected' : ''}>${String(m).replace('.', ',')} × le devis médian</option>`).join('')}</select></label>
    <label class="f">Ou montant fixe (F)<input data-set="manualThreshold" inputmode="numeric" value="${s.manualThreshold || ''}" placeholder="vide = automatique"></label></div></div>
  <div class="card form"><h3>Intelligence artificielle</h3><p class="help" style="margin:0">Fournisseur actuel : ${esc(S.ai)}. La clé d’un vrai modèle se renseigne dans le fichier .env du serveur.</p></div>
  ${S.mode === 'demo' ? `<div class="card form"><h3>Démo</h3><p class="help">Entreprise et clients fictifs, enregistrés dans ce navigateur uniquement.</p><button class="btn danger" data-act="reset">Remettre la démo à zéro</button></div>` : ''}`;
}

// ---------------- Fiche contact ----------------
function renderDrawer() {
  const d = $('#drawer');
  const c = ui.open && contact(ui.open);
  if (!c) { d.hidden = true; d.innerHTML = ''; return; }
  d.hidden = false;
  const w = c.wake;
  const sug = S.briefing.due.find((x) => x.id === c.id)?.suggestion;
  const draft = ui.drafts[c.id] ?? '';
  d.innerHTML = `<div class="panel" role="dialog" aria-label="Fiche contact">
    <div class="ph"><div><h2>${title(c)}</h2><div class="t3">${c.company ? esc(c.company) + ' · ' : ''}<span class="mono">+${esc(c.phone)}</span> · ${esc(S.stages[c.stage] || c.stage)}</div></div>
      <button class="btn sm quiet x" data-act="close" aria-label="Fermer">${ico('x')}</button></div>
    <div class="pb">
      ${c.handoff && !c.handoff.answered ? `<div class="note kola">L’agent vous a passé la main : ${esc(c.handoff.reason.charAt(0).toLowerCase() + c.handoff.reason.slice(1))}. Il ne répondra plus à ce client tant que vous ne lui rendez pas la main.</div>` : ''}
      <div class="card whybox"><span class="dot ${w?.temp || ''}"></span>${w ? `<b>${w.due ? 'À relancer aujourd’hui' : 'Réveil le ' + esc(longDate(w.wakeDate))}<span class="lvl">${esc(w.label)}</span></b><div class="t2">${esc(w.reason)}</div>` : '<b>Aucune relance prévue</b><div class="t2">Client à jour ou affaire close</div>'}</div>
      <div class="thread" id="thread">${ui.msgs.map((m) => `<div class="msg ${m.dir}">${esc(m.text)}<span class="meta">${m.dir === 'out' ? ({ agent: 'Agent Kola', relance: 'Relance', humain: 'Vous' }[m.by] || '') + ' · ' : ''}${esc(shortDate(m.at))} ${hhmm(m.at)}${m.status === 'echec' ? ' · non envoyé' : ''}</span></div>`).join('') || '<div class="msg sys">Pas encore de messages</div>'}</div>
      <div class="compose">
        <textarea id="draft" placeholder="Écrire à ${title(c)}" aria-label="Message">${esc(draft)}</textarea>
        <div class="row-acts"><button class="btn pri" data-act="sendDraft" data-id="${c.id}">${ico('send')}Envoyer</button>
          ${sug ? `<button class="btn" data-act="useSug" data-id="${c.id}">Relance proposée</button>` : ''}
          ${c.handoff ? `<button class="btn quiet" data-act="release" data-id="${c.id}">Rendre la main à l’agent</button>` : `<button class="btn quiet" data-act="takeover" data-id="${c.id}">Reprendre la main</button>`}
          <button class="btn quiet" data-act="snooze" data-id="${c.id}" data-days="7">Reporter de 7 jours</button></div>
      </div>
      <form class="card form" id="payForm" style="margin:0"><h3>Lien de paiement</h3><p class="help">Envoyé sur WhatsApp avec le numéro marchand et une référence.</p><div class="grid2">
        <label class="f">Montant (F)<input name="amount" inputmode="numeric" value="${esc(c.paymentDue?.amount || c.quoteAmount || c.estimate || '')}" required></label>
        <label class="f">Moyen<select name="operator"><option value="mtn">MTN MoMo</option><option value="orange">Orange Money</option></select></label>
        <label class="f">À régler le<input name="dueDate" type="date" value="${esc(isoDay(S.now))}"></label></div>
        <div class="acts"><button class="btn">Créer et envoyer le lien</button></div></form>
      <form class="card form" id="editForm" style="margin:0"><h3>Fiche</h3><p class="help">Vos corrections passent avant ce que Kola a déduit des messages.</p><div class="grid2">
        <label class="f">Nom<input name="name" value="${esc(c.name)}"></label><label class="f">Entreprise<input name="company" value="${esc(c.company)}"></label>
        <label class="f">Téléphone<input name="phone" value="${esc(c.phone)}"></label>
        <label class="f">Étape<select name="stage">${Object.entries(S.stages).map(([k, l]) => `<option value="${k}" ${c.stage === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f">Montant du devis (F)<input name="quoteAmount" inputmode="numeric" value="${esc(c.quoteAmount || '')}"></label>
        <label class="f">A promis de revenir le<input name="promiseDate" type="date" value="${esc(c.promiseDate || '')}"></label>
        <label class="f">Fin de contrat<input name="contractEnd" type="date" value="${esc(c.contractEnd || '')}"></label>
        <label class="f">Relancer le<input name="manualWake" type="date" value="${esc(c.manualWake || '')}"></label>
        <label class="f full">Notes<textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label></div>
        <div class="acts"><button class="btn pri">Enregistrer</button><button type="button" class="btn quiet danger" data-act="lost" data-id="${c.id}">Marquer comme perdu</button></div></form>
    </div></div>`;
  const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
}

// ---------------- Volet WhatsApp ----------------
function renderPhone() {
  const p = $('#phone');
  const demo = S.mode === 'demo';
  const tabs = demo ? [['client', 'Client'], ['gerant', 'Gérant']] : [['connexion', 'Connexion'], ['gerant', 'Gérant']];
  if (!tabs.some(([k]) => k === ui.phoneTab)) ui.phoneTab = tabs[0][0];
  const intro = demo ? ['Tester comme un client', 'Écrivez à la place d’un client pour voir l’agent répondre. Avec le serveur, ces messages viennent du vrai numéro WhatsApp.']
    : ['WhatsApp', 'Connexion du numéro de la PME et alertes envoyées au gérant.'];
  const body = ui.phoneTab === 'client' ? phoneClient() : ui.phoneTab === 'gerant' ? phoneOwner() : phoneConnection();
  p.innerHTML = `<div class="ttl"><b>${intro[0]}</b><span>${intro[1]}</span></div><div class="ptabs">${tabs.map(([k, l]) => `<button data-act="ptab" data-t="${k}" class="${ui.phoneTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
  const ch = p.querySelector('.chat'); if (ch) ch.scrollTop = ch.scrollHeight;
}
function phoneClient() {
  const c = ui.phoneId && contact(ui.phoneId);
  const opts = S.contacts.map((x) => `<option value="${x.id}" ${ui.phoneId === x.id ? 'selected' : ''}>${title(x)}</option>`).join('');
  const msgs = c ? ui.phoneMsgs : [];
  return `<div class="wahead"><span class="av">${c ? esc(initials(c)) : ico('user')}</span><select id="phoneSel" aria-label="Client"><option value="">Nouveau prospect</option>${opts}</select></div>
    <div class="chat">${c ? msgs.map((m) => `<div class="msg ${m.dir === 'in' ? 'out' : 'in'}">${esc(m.text)}<span class="meta">${m.dir === 'in' ? '' : ({ agent: 'Agent Kola · ', relance: 'Relance · ', humain: 'Vendeur · ' }[m.by] || '')}${hhmm(m.at)}</span></div>`).join('') : '<div class="msg sys">Un numéro inconnu écrit pour la première fois</div>'}
      ${c?.handoff && !c.handoff.answered ? '<div class="msg sys">L’agent a passé la main au vendeur</div>' : ''}</div>
    <div class="pfoot"><div class="chips">${SCENARIOS.map(([l], i) => `<button data-act="scen" data-i="${i}">${l}</button>`).join('')}</div>
      <form id="clientForm"><input id="clientMsg" placeholder="Message" autocomplete="off" aria-label="Message du client"><button class="send" aria-label="Envoyer">${ico('send')}</button></form></div>`;
}
function phoneOwner() {
  const notes = S.log.filter((l) => l.kind === 'notification');
  return `<div class="wahead"><span class="av" style="background:var(--kola);color:#fff">K</span><div style="flex:1"><b style="font-size:14px;font-weight:500">Kola</b><div class="t3" style="font-size:12px">briefing et alertes du gérant</div></div><button class="btn xs" data-act="sendBrief">Briefing maintenant</button></div>
    <div class="chat">${notes.length ? [...notes].reverse().map((n) => `<div class="msg in">${esc(n.text)}<span class="meta">${esc(shortDate(n.at))} ${hhmm(n.at)}</span></div>`).join('') : '<div class="msg sys">Aucune alerte pour l’instant</div>'}</div>`;
}
function phoneConnection() {
  const w = S.whatsapp || {};
  let main;
  if (w.state === 'qr' && w.qrDataUrl) main = `<div class="qr"><img alt="QR de connexion WhatsApp" src="${esc(w.qrDataUrl)}"></div><ol class="steps"><li>Sur le téléphone de la PME, ouvrez WhatsApp</li><li>Menu, puis Appareils connectés, puis Connecter un appareil</li><li>Scannez ce QR</li></ol>`;
  else if (w.state === 'connecte') main = `<div class="note">Connecté via ${esc(w.driver)}${w.me ? ' sur le <span class="mono">+' + esc(w.me) + '</span>' : ''}. Les messages reçus arrivent dans Kola.</div>`;
  else main = `<div class="note kola">État : ${esc(w.state || 'arrêté')} (${esc(w.driver || '?')}). Consultez le terminal du serveur.</div>`;
  return `<div class="conn">${main}<p class="t3" style="font-size:12px;margin:0">Pilote choisi dans .env : <span class="mono">WA_DRIVER=baileys</span> ou <span class="mono">wwebjs</span></p>
    ${S.testMode ? `<form id="testForm" class="card form" style="margin:0"><h3>Message de test</h3><div class="grid2" style="grid-template-columns:1fr"><label class="f">Numéro<input name="phone" value="237600000000"></label><label class="f">Texte<input name="text" placeholder="Bonjour, c’est combien ?"></label></div><div class="acts"><button class="btn">Injecter</button></div></form>` : ''}</div>`;
}

// ---------------- Événements ----------------
document.addEventListener('click', (e) => {
  if (e.target.id === 'drawer') { ui.open = null; renderDrawer(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const { act: a, id } = el.dataset;
  e.stopPropagation();
  switch (a) {
    case 'open': openContact(id); break;
    case 'close': ui.open = null; renderDrawer(); break;
    case 'quick': { const s = S.briefing.due.find((x) => x.id === id)?.suggestion; act(() => api.followUp(id, s), 'Relance envoyée'); break; }
    case 'snooze': act(() => api.snooze(id, Number(el.dataset.days)), `Reporté de ${el.dataset.days} jours`); break;
    case 'takeover': act(() => api.takeover(id), 'Vous avez la main, l’agent ne répond plus à ce client'); break;
    case 'release': act(() => api.release(id), 'L’agent reprend la conversation'); break;
    case 'lost': act(() => api.lost(id), 'Marqué comme perdu'); break;
    case 'useSug': ui.drafts[id] = S.briefing.due.find((x) => x.id === id)?.suggestion || ''; renderDrawer(); break;
    case 'sendDraft': { const t = ($('#draft')?.value || '').trim(); if (!t) return toast('Écrivez un message'); ui.drafts[id] = ''; act(() => api.send(id, t), 'Message envoyé'); break; }
    case 'filter': ui.filter = el.dataset.f; render(); break;
    case 'new': ui.adding = true; render(); break;
    case 'cancelNew': ui.adding = false; render(); break;
    case 'confirmPay': act(() => api.confirmPayment(el.dataset.pid), 'Paiement confirmé, reçu envoyé au client'); break;
    case 'advance': act(() => api.advance(Number(el.dataset.days)), Number(el.dataset.days) === 1 ? 'Jour suivant, nouveau briefing' : 'Une semaine plus tard'); break;
    case 'reset': ui.phoneId = null; act(() => api.reset(), 'Démo remise à zéro'); break;
    case 'ptab': ui.phoneTab = el.dataset.t; renderPhone(); break;
    case 'scen': { const inp = $('#clientMsg'); inp.value = SCENARIOS[Number(el.dataset.i)][1]; inp.focus(); break; }
    case 'sendBrief': act(() => api.sendBriefing(), 'Briefing envoyé au gérant'); break;
    case 'wa7': ui.wa7 = !ui.wa7; render(); break;
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.open) { ui.open = null; renderDrawer(); } });
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  if (e.target.id === 'draft' && ui.open) ui.drafts[ui.open] = e.target.value;
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'phoneSel') { ui.phoneId = t.value || null; ui.phoneMsgs = ui.phoneId ? await api.messages(ui.phoneId) : []; renderPhone(); }
  if (t.dataset.set) {
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.set === 'thresholdMultiplier') v = Number(v);
    if (t.dataset.set === 'manualThreshold') v = Number(String(v).replace(/\D/g, '')) || null;
    act(() => api.updateSettings({ [t.dataset.set]: v }), 'Réglage enregistré');
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, data = Object.fromEntries(new FormData(f));
  const num = (v) => Number(String(v || '').replace(/\D/g, '')) || null;
  if (f.id === 'clientForm') {
    const text = $('#clientMsg').value.trim(); if (!text) return;
    const c = ui.phoneId && contact(ui.phoneId);
    const phone = c ? c.phone : '2376' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
    act(async () => { const r = await api.inbound({ phone, name: c ? c.name : 'Nouveau prospect', text }); ui.phoneId = r.contact.id; }, null);
  }
  if (f.id === 'newForm') act(async () => { await api.addContact({ ...data, quoteAmount: num(data.quoteAmount) }); ui.adding = false; }, 'Contact ajouté');
  if (f.id === 'editForm') act(() => api.updateContact(ui.open, { ...data, quoteAmount: num(data.quoteAmount) }), 'Fiche enregistrée');
  if (f.id === 'payForm') act(() => api.paymentLink(ui.open, { amount: num(data.amount), operator: data.operator, dueDate: data.dueDate }), 'Lien de paiement envoyé');
  if (f.id === 'testForm') act(() => api.inbound({ phone: data.phone, text: data.text }), 'Message injecté');
  if (f.id === 'bizForm') {
    const catalog = String(data.catalog || '').split('\n').map((l) => l.split(';').map((x) => x.trim())).filter((p) => p[0] && num(p[1])).map(([name, price, unit]) => ({ name, price: num(price), unit: unit || '' }));
    const { briefingHour, catalog: _c, ...biz } = data;
    act(async () => { await api.updateBusiness({ ...biz, catalog }); await api.updateSettings({ briefingHour: Number(briefingHour) }); }, 'Entreprise enregistrée');
  }
});
async function openContact(id) { ui.open = id; ui.msgs = await api.messages(id); renderDrawer(); }
const VIEWS = ['aujourdhui', 'contacts', 'paiements', 'reglages', 'tester'];
function route() { const h = (location.hash || '').slice(1); ui.view = VIEWS.includes(h) ? h : 'aujourdhui'; if (S) render(); }
window.addEventListener('hashchange', route);

// ---------------- Démarrage ----------------
(async () => {
  try {
    if (MODE === 'server') api = (await import('./backend-http.js')).createHttpBackend();
    else api = await (await import('./backend-local.js')).createLocalBackend();
    route();
    await refresh();
    if (MODE === 'server') setInterval(() => { if (!ui.busy && !ui.open && !document.activeElement?.matches('input,textarea,select')) refresh().catch(() => {}); }, 4000);
  } catch (e) {
    $('#main').innerHTML = `<div class="card form"><h3>Kola n’a pas pu démarrer</h3><p class="help">${esc(e.message)}</p></div>`;
    console.error(e);
  }
})();
