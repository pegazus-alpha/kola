// Kola — tableau de bord. Même interface en démo (cœur dans le navigateur) et avec le serveur (WhatsApp réel).
import { formatFCFA, formatShort } from './core/amounts.js';
import { formatDay, formatAgo, isoDay } from './core/dates.js';

const MODE = document.querySelector('meta[name="kola-mode"]')?.content || 'demo';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WEEK = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (d) => { d = new Date(d); return `${WEEK[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const SCENARIOS = [
  ['Demande de prix', 'Bonjour, c\u2019est combien le sac de ciment ?'],
  ['Promesse datée', 'Merci, je vous rappelle lundi pour confirmer.'],
  ['« Je vais revenir »', 'D\u2019accord, je vais vous revenir.'],
  ['Accepte le devis', 'C\u2019est bon pour moi, on valide.'],
  ['Négocie', 'C\u2019est trop cher, faites un effort sur le prix.'],
  ['Veut un humain', 'Je préfère parler au responsable.'],
  ['Réclamation', 'Toujours pas livré depuis hier, je suis déçu.'],
  ['Pas intéressé', 'Non merci, on a déjà trouvé un fournisseur.'],
];

let api, S = null;
const ui = { view: 'briefing', open: null, msgs: [], phoneId: null, phoneTab: 'client', filter: 'tous', q: '', drafts: {}, busy: false };

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2800); }
const contact = (id) => S.contacts.find((c) => c.id === id);
const title = (c) => esc(c.name || '+' + c.phone);
const amountOf = (c) => c.paymentDue?.amount || c.quoteAmount || c.estimate || null;

async function refresh() {
  S = await api.state();
  if (ui.open) ui.msgs = await api.messages(ui.open);
  if (ui.phoneId) ui.phoneMsgs = await api.messages(ui.phoneId);
  render();
}
async function act(fn, ok) {
  if (ui.busy) return; ui.busy = true;
  try { await fn(); if (ok) toast(ok); await refresh(); } catch (e) { toast(e.message || 'Erreur'); } finally { ui.busy = false; }
}

// ---------------- Rendu ----------------
function render() {
  document.body.className = 'v-' + ui.view;
  $('#bizName').textContent = S.business.name || 'Mon entreprise';
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === ui.view));
  renderTop();
  const views = { briefing: vBriefing, contacts: vContacts, paiements: vPayments, reglages: vSettings, whatsapp: () => '' };
  $('#main').innerHTML = (views[ui.view] || vBriefing)();
  renderPhone();
  renderDrawer();
}

function renderTop() {
  const now = new Date(S.now);
  let clock = `<span class="hide-sm muted">${esc(longDate(now))}</span>`;
  if (S.mode === 'demo') {
    clock += ` <button class="btn sm" data-act="advance" data-days="1" title="Avancer la démo d'un jour">Demain</button>`
      + ` <button class="btn sm" data-act="advance" data-days="7">+7 jours</button>`
      + (S.offset ? ` <span class="chip">J+${S.offset}</span>` : '');
  }
  $('#clock').innerHTML = clock;
  const w = S.whatsapp || {};
  const labels = { connecte: ['ok', `WhatsApp connecté${w.me ? ' · +' + w.me : ''}`], qr: ['warn', 'QR à scanner'], connexion: ['warn', 'Connexion…'], reconnexion: ['warn', 'Reconnexion…'], deconnecte: ['', 'WhatsApp déconnecté'], demo: ['', 'Démo · WhatsApp non relié'] };
  const [cls, txt] = labels[w.state] || ['', 'WhatsApp arrêté'];
  $('#waChip').innerHTML = `<span class="chip ${cls}"><i></i>${esc(txt)}</span>`;
}

function rowCard(c, extra = '', sug = '') {
  const w = c.wake || {};
  const amt = amountOf(c);
  return `<div class="row${c.handoff && !c.handoff.answered ? ' hand' : ''}">
    <span class="dot ${w.temp || ''}"></span>
    <div><div class="nm">${title(c)}${c.company ? ` <span class="co">· ${esc(c.company)}</span>` : ''}${w.label ? `<span class="pill ${w.temp}">${esc(w.label)}</span>` : ''}</div>
      <div class="why">${esc(extra || w.reason || '')}</div></div>
    <div class="amt">${amt ? esc(formatFCFA(amt)) : ''}${amt && w.big ? '<small>gros devis</small>' : ''}${c.paymentDue ? '<small>à encaisser</small>' : ''}</div>
    <div class="acts">${sug}</div></div>`;
}

function vBriefing() {
  const b = S.briefing;
  const due = b.due.map((d) => ({ c: contact(d.id), sug: d.suggestion })).filter((x) => x.c);
  const hand = b.handoffs.map(contact).filter(Boolean);
  const upc = b.upcoming.map(contact).filter(Boolean);
  const st = S.stats;
  const notif = S.log.find((l) => l.kind === 'notification');
  return `<section class="hero">
    <div><div class="date">${esc(longDate(S.now))}</div>
      <h1>${due.length ? `${due.length} relance${due.length > 1 ? 's' : ''} aujourd’hui` : 'Aucune relance aujourd’hui'}</h1>
      ${b.moneyAtStake ? `<div class="money">${esc(formatFCFA(b.moneyAtStake))} en jeu</div>` : ''}
      <p class="muted">Classées par Kola : promesse datée d’abord, puis ceux qui attendent votre réponse, puis les devis qui vieillissent. Les gros devis restent discrets 30 jours.</p></div>
    <div class="bubble7"><span class="who">Message de ${S.settings.briefingHour} h sur votre WhatsApp</span>${esc(notif && notif.text.startsWith('Bonjour') ? notif.text : b.text)}</div>
  </section>
  <div class="figs">
    <div class="fig"><b>${due.length}</b><span>à relancer aujourd’hui</span></div>
    <div class="fig"><b>${hand.length}</b><span>à reprendre en main</span></div>
    <div class="fig"><b>${esc(formatShort(st.encaisse))}</b><span>encaissé via Kola</span></div>
    <div class="fig"><b>${st.autoShare}%</b><span>des messages envoyés par l’agent</span></div>
  </div>
  ${hand.length ? `<div class="sec"><h2>À reprendre en main</h2><span>L’agent s’est arrêté et attend votre réponse</span></div>
    <div class="list">${hand.map((c) => rowCard(c, c.handoff.reason, `<button class="btn sm pri" data-act="open" data-id="${c.id}">Répondre</button><button class="btn sm ghost" data-act="release" data-id="${c.id}">Rendre la main à l’agent</button>`)).join('')}</div>` : ''}
  <div class="sec"><h2>Relances du jour</h2><span>${S.settings.autoFollowUp ? 'Envoi automatique activé' : 'Un clic pour envoyer le message proposé'}</span></div>
  <div class="list">${due.length ? due.map(({ c, sug }) => rowCard(c, '', `<button class="btn sm pri" data-act="quick" data-id="${c.id}">Envoyer la relance</button><button class="btn sm" data-act="open" data-id="${c.id}">Voir le message</button><button class="btn sm ghost" data-act="snooze" data-id="${c.id}" data-days="3">Reporter de 3 jours</button>`)).join('') : '<div class="empty">Rien à relancer aujourd’hui. Kola vous préviendra le moment venu.</div>'}</div>
  ${upc.length ? `<div class="sec"><h2>Prochains réveils</h2><span>Kola les remettra en haut de la liste à la date prévue</span></div>
    <div class="upc">${upc.map((c) => `<div><time>${esc(formatDay(c.wake.wakeDate, S.now))}</time><span class="dot ${c.wake.temp}" style="width:8px;height:8px;border-radius:50%;flex:none"></span><button data-act="open" data-id="${c.id}">${title(c)}</button><span class="muted small">${esc(c.wake.reason)}</span></div>`).join('')}</div>` : ''}`;
}

function vContacts() {
  const f = ui.filter, q = ui.q.toLowerCase();
  const filters = [['tous', 'Tous'], ['nouveau', 'Nouveaux'], ['discussion', 'En discussion'], ['devis', 'Devis'], ['gagne', 'Gagnés'], ['client', 'Clients'], ['perdu', 'Perdus']];
  const list = S.contacts.filter((c) => (f === 'tous' || c.stage === f) && (!q || `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.wake ? new Date(a.wake.wakeDate) : Infinity) - (b.wake ? new Date(b.wake.wakeDate) : Infinity));
  return `<div class="sec" style="margin-top:0"><h2>Contacts</h2><span>${S.contacts.length} au total · pipeline ${esc(formatFCFA(S.stats.pipeline))}</span>
      <button class="btn sm pri" style="margin-left:auto" data-act="new">Ajouter un contact</button></div>
    <div class="tools"><input id="q" type="search" placeholder="Rechercher un nom, une entreprise, un numéro" value="${esc(ui.q)}">
      <div class="seg">${filters.map(([k, l]) => `<button data-act="filter" data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    ${ui.adding ? newContactForm() : ''}
    <table class="stack"><thead><tr><th>Contact</th><th>Étape</th><th>Montant</th><th>Prochaine relance</th><th>Pourquoi</th></tr></thead><tbody>
    ${list.map((c) => `<tr class="click" data-act="open" data-id="${c.id}"><td><b>${title(c)}</b>${c.company ? `<br><span class="muted small">${esc(c.company)}</span>` : ''}${c.handoff && !c.handoff.answered ? '<br><span class="pill chaud" style="margin:0">À reprendre</span>' : ''}</td>
      <td>${esc(S.stages[c.stage] || c.stage)}</td><td class="n">${amountOf(c) ? esc(formatFCFA(amountOf(c))) : ''}</td>
      <td>${c.wake ? `<span class="dot ${c.wake.temp}" style="display:inline-block;width:8px;height:8px;border-radius:50%"></span> ${esc(formatDay(c.wake.wakeDate, S.now))}` : '<span class="muted">—</span>'}</td>
      <td class="small">${esc(c.wake?.reason || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Aucun contact.</td></tr>'}
    </tbody></table>`;
}
function newContactForm() {
  return `<form class="card" id="newForm"><h3>Nouveau contact (rencontré en visite, par appel…)</h3>
    <div class="grid2"><label class="f">Nom<input name="name" required></label><label class="f">Téléphone WhatsApp<input name="phone" inputmode="tel" placeholder="6XX XX XX XX" required></label>
    <label class="f">Entreprise<input name="company"></label><label class="f">Montant du devis (F)<input name="quoteAmount" inputmode="numeric"></label></div>
    <label class="f" style="margin-top:12px">Notes<textarea name="notes" rows="2"></textarea></label>
    <div class="acts-row" style="margin-top:12px"><button class="btn pri">Enregistrer</button><button type="button" class="btn ghost" data-act="cancelNew">Annuler</button></div></form>`;
}

function vPayments() {
  const st = S.stats;
  return `<div class="sec" style="margin-top:0"><h2>Paiements Mobile Money</h2></div>
    <div class="figs" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="fig"><b>${esc(formatShort(st.encaisse))}</b><span>encaissé</span></div><div class="fig"><b>${esc(formatShort(st.enAttente))}</b><span>en attente</span></div><div class="fig"><b>${S.payments.length}</b><span>liens envoyés</span></div></div>
    <p class="muted small">Les liens sont créés depuis la fiche d’un contact, ou par l’agent quand un client accepte. Tant qu’aucun agrégateur de paiement n’est branché, vous confirmez la réception vous-même.</p>
    <table class="stack"><thead><tr><th>Client</th><th>Montant</th><th>Moyen</th><th>Référence</th><th>Statut</th></tr></thead><tbody>
    ${S.payments.map((p) => { const c = contact(p.contactId); return `<tr><td>${c ? title(c) : '—'}</td><td class="n">${esc(formatFCFA(p.amount))}</td><td>${p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo'}</td><td class="small">${esc(p.ref)}</td>
      <td>${p.status === 'paye' ? '<span class="pill tiede" style="margin:0">Reçu</span>' : `<button class="btn sm" data-act="confirmPay" data-pid="${esc(p.id)}">Confirmer la réception</button>`}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Aucun lien de paiement pour l’instant.</td></tr>'}
    </tbody></table>`;
}

function vSettings() {
  const b = S.business, s = S.settings, t = S.threshold;
  const catalog = (b.catalog || []).map((i) => `${i.name} ; ${i.price}${i.unit ? ' ; ' + i.unit : ''}`).join('\n');
  return `<div class="sec" style="margin-top:0"><h2>Réglages</h2></div>
  <form class="card" id="bizForm"><h3>Votre entreprise</h3><div class="grid2">
    <label class="f">Nom de l’entreprise<input name="name" value="${esc(b.name)}"></label>
    <label class="f">Prénom du gérant<input name="ownerName" value="${esc(b.ownerName)}"></label>
    <label class="f">WhatsApp du gérant (briefing et alertes)<input name="ownerPhone" inputmode="tel" value="${esc(b.ownerPhone)}"></label>
    <label class="f">Horaires<input name="hours" value="${esc(b.hours)}"></label>
    <label class="f">Adresse<input name="address" value="${esc(b.address)}"></label>
    <label class="f">Heure du briefing<select name="briefingHour">${[5, 6, 7, 8, 9].map((h) => `<option value="${h}" ${s.briefingHour === h ? 'selected' : ''}>${h} h</option>`).join('')}</select></label>
    <label class="f">Numéro marchand MTN MoMo<input name="mtnNumber" value="${esc(b.mtnNumber)}"></label>
    <label class="f">Numéro marchand Orange Money<input name="orangeNumber" value="${esc(b.orangeNumber)}"></label></div>
    <label class="f" style="margin-top:12px">Catalogue, un article par ligne : nom ; prix ; unité (l’agent s’en sert pour répondre aux prix)<textarea name="catalog" rows="5">${esc(catalog)}</textarea></label>
    <div class="acts-row" style="margin-top:12px"><button class="btn pri">Enregistrer</button></div></form>
  <div class="card"><h3>Agent et relances</h3>
    <label class="sw"><input type="checkbox" data-set="autoReply" ${s.autoReply ? 'checked' : ''}><div><b>L’agent répond aux clients</b><span>Il répond aux questions simples (prix, horaires, adresse), note les promesses et passe la main dès qu’un client négocie, se plaint ou demande quelqu’un.</span></div></label>
    <label class="sw"><input type="checkbox" data-set="autoFollowUp" ${s.autoFollowUp ? 'checked' : ''}><div><b>Relances automatiques</b><span>Kola envoie lui-même les relances du jour. Prévu pour l’offre payante, sur l’API officielle WhatsApp : avec Baileys ou whatsapp-web.js, des envois en nombre exposent le numéro à un blocage.</span></div></label>
  </div>
  <div class="card"><h3>Seuil « gros devis »</h3>
    <p class="muted small" style="margin-top:0">Au-dessus de ce montant, Kola relance avec discrétion (30 jours minimum). Calculé sur vos devis : ${t.source === 'auto' ? `${t.multiplier} × votre devis médian (${esc(formatFCFA(t.median))}, sur ${t.sample} devis)` : t.source === 'manuel' ? 'valeur fixée par vous' : 'valeur par défaut, en attendant 3 devis'}.</p>
    <div style="font-family:var(--sg);font-size:26px;font-weight:600;margin-bottom:10px">${esc(formatFCFA(t.value))}</div>
    <div class="grid2"><label class="f">Multiplicateur<select data-set="thresholdMultiplier">${[1.5, 2, 3, 4].map((m) => `<option value="${m}" ${Number(s.thresholdMultiplier) === m ? 'selected' : ''}>${String(m).replace('.', ',')} × le devis médian</option>`).join('')}</select></label>
    <label class="f">Ou montant fixe (F)<input data-set="manualThreshold" inputmode="numeric" value="${s.manualThreshold || ''}" placeholder="laisser vide = automatique"></label></div></div>
  <div class="card"><h3>Intelligence artificielle</h3><p class="muted small" style="margin:0">Fournisseur actuel : ${esc(S.ai)}. Une clé d’API se renseigne dans le fichier .env du serveur, jamais dans le tableau de bord.</p></div>
  ${S.mode === 'demo' ? `<div class="card"><h3>Démo</h3><p class="muted small" style="margin-top:0">Les données sont fictives et restent dans ce navigateur.</p><button class="btn danger" data-act="reset">Remettre la démo à zéro</button></div>` : ''}`;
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
  const amt = c.quoteAmount || c.estimate || '';
  d.innerHTML = `<div class="panel" role="dialog" aria-label="Fiche contact">
    <div class="ph"><div><h2>${title(c)}</h2><div class="muted small">${esc(c.company || '')}${c.company ? ' · ' : ''}+${esc(c.phone)} · ${esc(S.stages[c.stage] || c.stage)}</div></div>
      <button class="btn sm x" data-act="close" aria-label="Fermer">Fermer</button></div>
    <div class="pb">
      ${c.handoff && !c.handoff.answered ? `<div class="note amb"><b>L’agent vous a passé la main :</b> ${esc(c.handoff.reason)}. Il ne répondra plus à ce client tant que vous ne lui rendez pas la main.</div>` : ''}
      <div class="why-box">${w ? `<span class="pill ${w.temp}" style="margin:0 0 6px">${esc(w.label)}</span><br><b>${w.due ? 'À relancer aujourd’hui' : 'Réveil le ' + esc(formatDay(w.wakeDate, S.now))}</b><div class="muted">${esc(w.reason)}</div>` : '<b>Aucune relance prévue</b><div class="muted">Client à jour ou affaire close.</div>'}</div>
      <div class="thread" id="thread">${ui.msgs.map((m) => `<div class="msg ${m.dir}">${esc(m.text)}<small>${m.dir === 'out' ? ({ agent: 'Agent Kola', relance: 'Relance', humain: 'Vous' }[m.by] || '') + ' · ' : ''}${esc(formatDay(m.at, S.now))} ${new Date(m.at).toTimeString().slice(0, 5)}${m.status === 'echec' ? ' · non envoyé' : ''}</small></div>`).join('') || '<div class="muted small">Pas encore de messages.</div>'}</div>
      <div class="compose">
        ${sug ? `<button class="btn sm" data-act="useSug" data-id="${c.id}" style="align-self:flex-start">Utiliser la relance proposée</button>` : ''}
        <textarea id="draft" placeholder="Écrire à ${title(c)} sur WhatsApp…">${esc(draft)}</textarea>
        <div class="acts-row"><button class="btn pri" data-act="sendDraft" data-id="${c.id}">Envoyer sur WhatsApp</button>
          ${c.handoff ? `<button class="btn" data-act="release" data-id="${c.id}">Rendre la main à l’agent</button>` : `<button class="btn" data-act="takeover" data-id="${c.id}">Reprendre la main</button>`}
          <button class="btn ghost" data-act="snooze" data-id="${c.id}" data-days="7">Reporter d’une semaine</button></div>
      </div>
      <form class="card" id="payForm" style="margin:0"><h3>Lien de paiement Mobile Money</h3><div class="grid2">
        <label class="f">Montant (F)<input name="amount" inputmode="numeric" value="${esc(c.paymentDue?.amount || amt)}" required></label>
        <label class="f">Moyen<select name="operator"><option value="mtn">MTN MoMo</option><option value="orange">Orange Money</option></select></label>
        <label class="f">À régler le<input name="dueDate" type="date" value="${esc(isoDay(S.now))}"></label></div>
        <div class="acts-row" style="margin-top:12px"><button class="btn">Créer et envoyer le lien</button></div></form>
      <form class="card" id="editForm" style="margin:0"><h3>Fiche</h3><div class="grid2">
        <label class="f">Nom<input name="name" value="${esc(c.name)}"></label><label class="f">Entreprise<input name="company" value="${esc(c.company)}"></label>
        <label class="f">Téléphone<input name="phone" value="${esc(c.phone)}"></label>
        <label class="f">Étape<select name="stage">${Object.entries(S.stages).map(([k, l]) => `<option value="${k}" ${c.stage === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f">Montant du devis (F)<input name="quoteAmount" inputmode="numeric" value="${esc(c.quoteAmount || '')}"></label>
        <label class="f">A promis de revenir le<input name="promiseDate" type="date" value="${esc(c.promiseDate || '')}"></label>
        <label class="f">Fin de contrat<input name="contractEnd" type="date" value="${esc(c.contractEnd || '')}"></label>
        <label class="f">Relancer le (forcer une date)<input name="manualWake" type="date" value="${esc(c.manualWake || '')}"></label></div>
        <label class="f" style="margin-top:12px">Notes<textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
        <div class="acts-row" style="margin-top:12px"><button class="btn pri">Enregistrer la fiche</button><button type="button" class="btn ghost danger" data-act="lost" data-id="${c.id}">Marquer comme perdu</button></div></form>
    </div></div>`;
  const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
}

// ---------------- Volet WhatsApp ----------------
function renderPhone() {
  const p = $('#phone');
  const tabs = S.mode === 'demo' ? [['client', 'Côté client'], ['gerant', 'WhatsApp du gérant']] : [['connexion', 'Connexion'], ['gerant', 'Alertes du gérant']];
  if (!tabs.some(([k]) => k === ui.phoneTab)) ui.phoneTab = tabs[0][0];
  let body = '';
  if (ui.phoneTab === 'client') body = phoneClient();
  else if (ui.phoneTab === 'gerant') body = phoneOwner();
  else body = phoneConnection();
  p.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button data-act="ptab" data-t="${k}" class="${ui.phoneTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="pbody">${body}</div>`;
  const ch = p.querySelector('.chat'); if (ch) ch.scrollTop = ch.scrollHeight;
}
function phoneClient() {
  const opts = S.contacts.map((c) => `<option value="${c.id}" ${ui.phoneId === c.id ? 'selected' : ''}>${title(c)}</option>`).join('');
  const msgs = ui.phoneId ? (ui.phoneMsgs || []) : [];
  return `<div class="phead"><div class="small muted">Démo : écrivez à la place d’un client pour voir l’agent répondre. Avec le serveur, ces messages arrivent du vrai numéro WhatsApp de la PME.</div>
    <select id="phoneSel"><option value="">Nouveau client (numéro inconnu)</option>${opts}</select></div>
    <div class="chat">${ui.phoneId ? msgs.map((m) => `<div class="msg ${m.dir === 'in' ? 'out' : 'in'}">${esc(m.text)}<small>${m.dir === 'in' ? 'Client' : ({ agent: 'Agent Kola', relance: 'Relance', humain: 'Vendeur' }[m.by] || '')}</small></div>`).join('') : '<div class="sys">Choisissez un client, ou écrivez comme un nouveau prospect.</div>'}
      ${ui.phoneId && contact(ui.phoneId)?.handoff && !contact(ui.phoneId).handoff.answered ? '<div class="sys">L’agent a passé la main au vendeur</div>' : ''}</div>
    <div class="pfoot"><div class="scen">${SCENARIOS.map(([l, t], i) => `<button data-act="scen" data-i="${i}">${l}</button>`).join('')}</div>
      <form id="clientForm"><input id="clientMsg" placeholder="Message du client…" autocomplete="off"><button class="btn pri">Envoyer</button></form></div>`;
}
function phoneOwner() {
  const notes = S.log.filter((l) => l.kind === 'notification');
  return `<div class="phead"><div class="small muted">Ce que le gérant reçoit sur son WhatsApp : le briefing de ${S.settings.briefingHour} h et les alertes quand l’agent passe la main.</div>
    <button class="btn sm" data-act="sendBrief" style="align-self:flex-start">Recevoir le briefing maintenant</button></div>
    <div class="chat">${notes.length ? [...notes].reverse().map((n) => `<div class="msg in">${esc(n.text)}<small>Kola · ${esc(formatDay(n.at, S.now))} ${new Date(n.at).toTimeString().slice(0, 5)}</small></div>`).join('') : '<div class="sys">Aucune alerte pour l’instant.</div>'}</div>`;
}
function phoneConnection() {
  const w = S.whatsapp || {};
  let main = '';
  if (w.state === 'qr' && w.qrDataUrl) main = `<div class="qr"><img alt="QR de connexion WhatsApp" src="${esc(w.qrDataUrl)}"></div><ol class="steps"><li>Sur le téléphone de la PME, ouvrez WhatsApp.</li><li>Menu ⋮ puis Appareils connectés, puis Connecter un appareil.</li><li>Scannez ce QR.</li></ol>`;
  else if (w.state === 'connecte') main = `<div class="note">WhatsApp connecté via ${esc(w.driver)}${w.me ? ' sur le +' + esc(w.me) : ''}. Les messages reçus arrivent dans Kola.</div>`;
  else main = `<div class="note amb">État : ${esc(w.state || 'arrêté')} (${esc(w.driver || '?')}). Consultez le terminal du serveur.</div>`;
  return `<div class="pb" style="overflow-y:auto">${main}
    <p class="muted small">Pilote choisi dans .env : WA_DRIVER=baileys ou WA_DRIVER=wwebjs.</p>
    ${S.testMode ? `<form id="testForm" class="card" style="margin:0"><h3>Message de test</h3><label class="f">Numéro<input name="phone" value="237600000000"></label><label class="f" style="margin-top:8px">Texte<input name="text" placeholder="Bonjour, c’est combien ?"></label><div class="acts-row" style="margin-top:10px"><button class="btn">Injecter</button></div></form>` : ''}</div>`;
}

// ---------------- Événements ----------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const { act: a, id } = el.dataset;
  if (el.tagName === 'A') return;
  switch (a) {
    case 'open': openContact(id); break;
    case 'close': ui.open = null; renderDrawer(); break;
    case 'quick': { const s = S.briefing.due.find((x) => x.id === id)?.suggestion; act(() => api.followUp(id, s), 'Relance envoyée'); break; }
    case 'snooze': act(() => api.snooze(id, Number(el.dataset.days)), `Reporté de ${el.dataset.days} jours`); break;
    case 'takeover': act(() => api.takeover(id), 'Vous avez la main : l’agent ne répond plus à ce client'); break;
    case 'release': act(() => api.release(id), 'L’agent reprend la conversation'); break;
    case 'lost': act(() => api.lost(id), 'Marqué comme perdu'); break;
    case 'useSug': ui.drafts[id] = S.briefing.due.find((x) => x.id === id)?.suggestion || ''; renderDrawer(); break;
    case 'sendDraft': { const t = ($('#draft')?.value || '').trim(); if (!t) return toast('Écrivez un message'); ui.drafts[id] = ''; act(() => api.send(id, t), 'Message envoyé'); break; }
    case 'filter': ui.filter = el.dataset.f; render(); break;
    case 'new': ui.adding = true; render(); break;
    case 'cancelNew': ui.adding = false; render(); break;
    case 'confirmPay': act(() => api.confirmPayment(el.dataset.pid), 'Paiement confirmé, reçu envoyé au client'); break;
    case 'advance': act(() => api.advance(Number(el.dataset.days)), Number(el.dataset.days) === 1 ? 'Un jour plus tard : nouveau briefing' : 'Une semaine plus tard'); break;
    case 'reset': act(() => api.reset(), 'Démo remise à zéro'); break;
    case 'ptab': ui.phoneTab = el.dataset.t; renderPhone(); break;
    case 'scen': { const inp = $('#clientMsg'); inp.value = SCENARIOS[Number(el.dataset.i)][1]; inp.focus(); break; }
    case 'sendBrief': act(() => api.sendBriefing(), 'Briefing envoyé au gérant'); break;
  }
  if (e.target.closest('.drawer') && e.target.id === 'drawer') { ui.open = null; renderDrawer(); }
});
document.addEventListener('mousedown', (e) => { if (e.target.id === 'drawer') { ui.open = null; renderDrawer(); } });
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
function route() { ui.view = (location.hash || '#briefing').slice(1) || 'briefing'; if (S) render(); }
window.addEventListener('hashchange', route);

// ---------------- Démarrage ----------------
(async () => {
  try {
    if (MODE === 'server') api = (await import('./backend-http.js')).createHttpBackend();
    else api = await (await import('./backend-local.js')).createLocalBackend();
    ui.view = (location.hash || '#briefing').slice(1) || 'briefing';
    await refresh();
    if (MODE === 'server') setInterval(() => { if (!ui.busy && !document.activeElement?.matches('input,textarea,select')) refresh().catch(() => {}); }, 4000);
  } catch (e) {
    $('#main').innerHTML = `<div class="card"><h3>Kola n’a pas pu démarrer</h3><p class="muted">${esc(e.message)}</p></div>`;
    console.error(e);
  }
})();
