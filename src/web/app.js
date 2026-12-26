// Kola — boîte de conversations WhatsApp tenue par l'agent, fiches clients, relances en plus.
// Responsive : une colonne sur téléphone ; liste + conversation sur tablette ; + fiche sur grand écran.
// Même code en démo (cœur Kola dans le navigateur) et avec le serveur (WhatsApp réel).
import { diffDays, isoDay } from './core/dates.js';

const MODE = document.querySelector('meta[name="kola-mode"]')?.content || 'demo';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WEEK = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dShort = (d) => { d = new Date(d); return `${d.getDate()} ${MO[d.getMonth()]}`; };
const hhmm = (d) => new Date(d).toTimeString().slice(0, 5);
const money = (n) => (n == null ? '' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0F');
const ic = (n, cls = '') => `<i class="ph ph-${n} ico ${cls}" aria-hidden="true"></i>`;
const icf = (n, cls = '') => `<i class="ph-fill ph-${n} ico ${cls}" aria-hidden="true"></i>`;
const SCENARIOS = [
  ['Demande de prix', 'Bonjour, c\u2019est combien le sac de ciment ?'],
  ['Horaires', 'Vous êtes ouverts jusqu\u2019à quelle heure ?'],
  ['Promesse datée', 'Merci, je vous rappelle lundi pour confirmer.'],
  ['Je vais revenir', 'D\u2019accord, je vais vous revenir.'],
  ['Accepte', 'C\u2019est bon pour moi, on valide.'],
  ['Négocie', 'C\u2019est trop cher, faites un effort.'],
  ['Veut un humain', 'Je préfère parler au responsable.'],
];

let api, S = null;
const ui = { tab: 'conversations', sel: null, msgs: [], fiche: false, list: 'all', q: '', draft: '', asClient: false, modal: null, busy: false, theme: localStorage.getItem('kola-theme') || 'auto' };

const C = (id) => S.contacts.find((c) => c.id === id);
const nameOf = (c) => esc(c.name || '+' + c.phone);
const initials = (c) => (c.name || '?').replace(/^(M\.|Mme|Mlle|Dr)\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const amountOf = (c) => c.paymentDue?.amount || c.quoteAmount || c.estimate || null;
const waiting = (c) => !!(c?.handoff && !c.handoff.answered);
const human = (c) => !!c?.handoff;
const avatar = (c, size = 'w-10 h-10 text-sm') => `<span class="${size} shrink-0 rounded-full grid place-items-center font-semibold ${waiting(c) ? 'bg-flag-gold text-flag-ink' : 'bg-black/[.06] text-ink-2 dark:bg-white/[.08] dark:text-[#C9C5BC]'}">${c ? esc(initials(c)) : ic('user-plus')}</span>`;
const when = (d) => (diffDays(S.now, d) === 0 ? hhmm(d) : diffDays(S.now, d) === 1 ? 'hier' : dShort(d));

function toast(t) { const el = $('#toast'); el.firstElementChild.textContent = t; el.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => (el.style.opacity = 0), 2200); }
function applyTheme() {
  const dark = ui.theme === 'dark' || (ui.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

async function refresh() {
  S = await api.state();
  if (ui.sel && ui.sel !== 'new' && !C(ui.sel)) ui.sel = null;
  ui.msgs = ui.sel && ui.sel !== 'new' ? await api.messages(ui.sel) : [];
  render();
}
async function act(fn, ok) {
  if (ui.busy) return; ui.busy = true;
  try { await fn(); await refresh(); if (ok) toast(ok); } catch (e) { toast(e.message || 'Erreur'); } finally { ui.busy = false; }
}

// ---------------- Coque responsive ----------------
function render() {
  const chatOpen = !!ui.sel && ui.tab !== 'reglages';
  const navItems = [['conversations', 'chats-circle', 'Conversations', S.briefing.handoffs.length], ['clients', 'address-book', 'Clients', 0], ['reglages', 'gear-six', 'Réglages', 0]];
  const rail = `<nav class="hidden md:flex flex-col w-[72px] xl:w-[232px] shrink-0 side border-r bd py-4 px-3 gap-1">
      <div class="flex items-center gap-2.5 px-2 pb-5"><span class="w-9 h-9 rounded-xl bg-flag-gold grid place-items-center text-flag-ink">${icf('chat-teardrop-text', 'text-[20px]')}</span><div class="hidden xl:block leading-tight"><b class="block text-[17px] font-semibold">Kola</b><span class="text-xs muted">${esc(S.business.name)}</span></div></div>
      ${navItems.map(([k, i, l, n]) => `<a href="#${k}" class="relative flex items-center gap-3 h-11 px-3 rounded-xl font-medium ${ui.tab === k ? 'sel text-ink dark:text-[#EDEBE6]' : 'sub row-hover'}">${ui.tab === k ? icf(i, 'text-flag-deep dark:text-flag-gold') : ic(i)}<span class="hidden xl:inline">${l}</span>${n ? `<span class="absolute xl:static top-1.5 right-1.5 xl:ml-auto min-w-5 h-5 px-1.5 rounded-full bg-flag-gold text-flag-ink text-[11px] font-semibold grid place-items-center">${n}</span>` : ''}</a>`).join('')}
      <div class="mt-auto hidden xl:block px-3 text-xs muted">${S.mode === 'demo' ? 'Démo · données fictives' : esc(statusText())}</div></nav>`;
  const tabbar = `<nav class="md:hidden fixed bottom-0 inset-x-0 z-20 panel border-t bd grid grid-cols-3 pb-[env(safe-area-inset-bottom)] ${chatOpen ? 'hidden' : ''}">
      ${navItems.map(([k, i, l, n]) => `<a href="#${k}" class="relative flex flex-col items-center justify-center gap-1 h-16 text-xs font-medium ${ui.tab === k ? 'text-flag-deep dark:text-flag-gold' : 'muted'}">${ui.tab === k ? icf(i, 'text-[24px]') : ic(i, 'text-[24px]')}${l}${n ? `<span class="absolute top-2 left-1/2 ml-2 min-w-5 h-5 px-1.5 rounded-full bg-flag-gold text-flag-ink text-[11px] font-semibold grid place-items-center">${n}</span>` : ''}</a>`).join('')}</nav>`;
  let body;
  if (ui.tab === 'reglages') body = `<main class="flex-1 min-w-0 overflow-y-auto pb-24 md:pb-0">${vSettings()}</main>`;
  else {
    const list = `<section class="flex flex-col w-full md:w-[340px] lg:w-[360px] shrink-0 panel md:border-r bd ${chatOpen ? 'hidden md:flex' : 'flex'}">${ui.tab === 'clients' ? vClients() : vInbox()}</section>`;
    const main = `<main class="flex-1 min-w-0 flex-col ${chatOpen ? 'flex' : 'hidden md:flex'} bg-[#FBFBFA] dark:bg-night-0">${ui.sel ? vChat() : vEmpty()}</main>`;
    const c = ui.sel && ui.sel !== 'new' ? C(ui.sel) : null;
    const fiche = c ? `<aside class="hidden 2xl:flex flex-col w-[360px] shrink-0 panel border-l bd overflow-y-auto">${vFiche(c)}</aside>` : '';
    body = list + main + fiche;
  }
  $('#app').innerHTML = rail + body + tabbar;
  renderModal();
  const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
}
const statusText = () => ({ connecte: 'WhatsApp connecté', qr: 'QR à scanner', connexion: 'Connexion…', reconnexion: 'Reconnexion…', deconnecte: 'WhatsApp déconnecté' }[S.whatsapp?.state] || 'WhatsApp arrêté');

// ---------------- Conversations ----------------
function inboxRows() {
  return S.contacts.filter((c) => c.last && c.stage !== 'perdu')
    .sort((a, b) => (waiting(b) - waiting(a)) || (new Date(b.last.at) - new Date(a.last.at)));
}
function vInbox() {
  const due = S.briefing.due.map((d) => C(d.id)).filter(Boolean);
  const head = `<header class="px-4 pt-5 pb-3 flex items-center gap-2"><h1 class="text-2xl font-semibold tracking-tight">${ui.list === 'relances' ? `<button class="btn-ghost h-9 px-2 -ml-2" data-act="list" data-v="all" aria-label="Retour">${ic('caret-left')}</button>Relances` : 'Conversations'}</h1>
    ${S.mode === 'demo' && ui.list !== 'relances' ? `<button class="btn-soft h-9 px-3 ml-auto text-sm" data-act="newProspect">${ic('user-plus', 'text-[18px]')}<span class="hidden sm:inline">Prospect</span></button>` : ''}</header>`;
  if (ui.list === 'relances') {
    return head + `<p class="px-4 pb-3 text-sm sub">Kola propose un message pour chacun. Un clic l’envoie.</p><div class="flex-1 overflow-y-auto pb-24 md:pb-4">${due.map((c) => `<div class="flex items-center gap-3 px-4 py-3 border-t bd">${avatar(c)}
      <button class="flex-1 min-w-0 text-left" data-act="open" data-id="${c.id}"><b class="block font-medium truncate">${nameOf(c)}</b><span class="block text-sm muted truncate">${esc(c.wake.reason)}</span></button>
      <button class="btn-gold h-9 px-3 text-sm" data-act="relance" data-id="${c.id}">${ic('paper-plane-tilt', 'text-[18px]')}Relancer</button></div>`).join('') || '<p class="px-4 py-8 text-center muted">Aucune relance aujourd’hui</p>'}</div>`;
  }
  const rows = inboxRows();
  return head + (due.length ? `<button class="mx-4 mb-3 flex items-center gap-3 rounded-xl px-3.5 h-12 bg-flag-gold/[.18] dark:bg-flag-gold/[.10] text-left" data-act="list" data-v="relances">${ic('bell-ringing', 'text-flag-deep dark:text-flag-gold')}<span class="flex-1 text-[15px] font-medium">${due.length} relance${due.length > 1 ? 's' : ''} aujourd’hui</span>${ic('caret-right', 'text-[16px] muted')}</button>` : '')
    + `<div class="flex-1 overflow-y-auto pb-24 md:pb-2">${rows.map((c) => {
      const m = c.last; const by = m.dir === 'out' ? (m.by === 'agent' ? `${ic('robot', 'text-[15px] align-[-2px]')} ` : 'Vous : ') : '';
      return `<button class="w-full flex items-center gap-3 px-4 py-3 text-left row-hover ${ui.sel === c.id ? 'sel' : ''}" data-act="open" data-id="${c.id}">${avatar(c, 'w-12 h-12 text-[15px]')}
        <span class="flex-1 min-w-0"><span class="flex items-baseline gap-2"><b class="flex-1 font-medium truncate">${nameOf(c)}</b><span class="text-xs muted shrink-0">${when(m.at)}</span></span>
        <span class="flex items-center gap-2 mt-0.5"><span class="flex-1 text-sm sub truncate">${by}${esc(m.text)}</span>${waiting(c) ? '<span class="chip-gold">À reprendre</span>' : ''}</span></span></button>`;
    }).join('') || '<p class="px-4 py-8 text-center muted">Aucune conversation</p>'}</div>`;
}
function vEmpty() {
  return `<div class="m-auto text-center px-8 max-w-sm"><span class="mx-auto mb-4 w-14 h-14 rounded-2xl bg-flag-gold/20 grid place-items-center text-flag-deep dark:text-flag-gold">${ic('chats-circle', 'text-[28px]')}</span>
    <p class="font-medium">Choisis une conversation</p><p class="text-sm muted mt-1">Kola répond seul aux questions simples et te passe la main quand il le faut.</p></div>`;
}
function vChat() {
  const isNew = ui.sel === 'new';
  const c = isNew ? null : C(ui.sel);
  const st = isNew ? 'Nouveau numéro' : human(c) ? 'Vous avez la main' : 'Kola répond';
  let lastDay = null;
  const msgs = ui.msgs.map((m) => {
    const day = new Date(m.at).toDateString();
    const sep = day !== lastDay ? `<div class="self-center my-2 text-xs muted">${diffDays(S.now, m.at) === 0 ? 'Aujourd’hui' : dShort(m.at)}</div>` : '';
    lastDay = day;
    const meta = `<span class="block text-right text-[11px] mt-1 muted">${hhmm(m.at)}</span>`;
    if (m.dir === 'in') return sep + `<div class="self-start max-w-[78%] rounded-2xl rounded-tl-md px-3.5 py-2 bg-white border bd dark:bg-night-2 shadow-soft whitespace-pre-wrap text-[15px] leading-[21px]">${esc(m.text)}${meta}</div>`;
    const agent = m.by === 'agent';
    return sep + `<div class="self-end max-w-[78%] rounded-2xl rounded-tr-md px-3.5 py-2 whitespace-pre-wrap text-[15px] leading-[21px] ${agent ? 'bg-[#FFF6CC] border border-[#F1E29A] dark:bg-[#29240F] dark:border-[#3D3416]' : 'bg-black/[.05] dark:bg-white/[.08]'}"><span class="flex items-center gap-1 text-[12px] font-semibold mb-0.5 ${agent ? 'text-flag-deep dark:text-flag-gold' : 'muted'}">${agent ? ic('robot', 'text-[14px]') + 'Kola' : m.by === 'relance' ? ic('bell-ringing', 'text-[14px]') + 'Relance' : 'Vous'}</span>${esc(m.text)}${meta}</div>`;
  }).join('');
  const sug = c && S.briefing.due.find((x) => x.id === c.id)?.suggestion;
  let composer;
  const seg = S.mode === 'demo' && !isNew ? `<div class="flex gap-1 p-1 rounded-xl bg-black/[.05] dark:bg-white/[.06] w-max mx-auto mb-2 text-sm">
      <button class="h-8 px-3 rounded-lg font-medium ${!ui.asClient ? 'bg-white dark:bg-night-3 shadow-soft' : 'muted'}" data-act="as" data-v="0">Vous</button>
      <button class="h-8 px-3 rounded-lg font-medium ${ui.asClient ? 'bg-white dark:bg-night-3 shadow-soft' : 'muted'}" data-act="as" data-v="1">Client (démo)</button></div>` : '';
  if (ui.asClient || isNew) {
    composer = `${seg}<div class="flex gap-2 overflow-x-auto no-scrollbar pb-2">${SCENARIOS.map(([l], i) => `<button class="chip-mute h-8 px-3 shrink-0" data-act="scen" data-i="${i}">${l}</button>`).join('')}</div>
      <form id="clientForm" class="flex gap-2"><input id="clientMsg" class="field rounded-full" placeholder="Message du client" autocomplete="off" aria-label="Message du client"><button class="w-11 h-11 shrink-0 rounded-full bg-flag-gold text-flag-ink grid place-items-center" aria-label="Envoyer">${icf('paper-plane-tilt')}</button></form>`;
  } else if (!human(c)) {
    composer = `${seg}<div class="flex items-center gap-3 rounded-2xl px-4 py-3 bg-flag-gold/[.12] dark:bg-flag-gold/[.08]">${ic('robot', 'text-flag-deep dark:text-flag-gold')}<span class="flex-1 text-sm">Kola répond à ce client</span><button class="btn-gold h-9 px-3 text-sm" data-act="takeover" data-id="${c.id}">${ic('hand', 'text-[18px]')}Prendre la main</button></div>`;
  } else {
    composer = `${seg}${sug && !ui.draft ? `<button class="mb-2 w-full text-left rounded-xl px-3 py-2 text-sm border bd row-hover truncate" data-act="useSug" data-id="${c.id}"><b class="text-flag-deep dark:text-flag-gold font-semibold">Relance proposée</b> <span class="sub">${esc(sug)}</span></button>` : ''}
      <form id="composer" class="flex items-end gap-2"><textarea id="draft" rows="1" class="field h-auto min-h-11 py-2.5 resize-none rounded-3xl" placeholder="Votre message" aria-label="Votre message">${esc(ui.draft)}</textarea><button class="w-11 h-11 shrink-0 rounded-full bg-flag-gold text-flag-ink grid place-items-center" aria-label="Envoyer">${icf('paper-plane-tilt')}</button></form>
      <button class="mt-2 text-sm sub hover:underline" data-act="release" data-id="${c.id}">${ic('robot', 'text-[16px] align-[-3px]')} Rendre la main à Kola</button>`;
  }
  return `<header class="h-16 shrink-0 flex items-center gap-3 px-2 md:px-4 panel border-b bd">
      <button class="md:hidden btn-ghost h-10 w-10 px-0" data-act="back" aria-label="Retour">${ic('caret-left', 'text-[22px]')}</button>
      ${avatar(c)}<button class="flex-1 min-w-0 text-left" data-act="fiche" ${isNew ? 'disabled' : ''}><b class="block font-medium truncate">${c ? nameOf(c) : 'Nouveau prospect'}</b><span class="block text-xs ${human(c) ? 'text-flag-deep dark:text-flag-gold font-medium' : 'muted'}">${st}</span></button>
      ${c ? `<button class="2xl:hidden btn-ghost h-10 w-10 px-0" data-act="fiche" aria-label="Fiche client">${ic('info', 'text-[22px]')}</button>` : ''}</header>
    <div id="thread" class="flex-1 overflow-y-auto flex flex-col gap-1.5 px-3 md:px-8 py-4">${msgs || '<p class="m-auto text-sm muted">Écrivez comme un nouveau prospect pour voir Kola répondre</p>'}</div>
    <div class="shrink-0 panel border-t bd px-3 md:px-8 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">${composer}</div>`;
}

// ---------------- Fiche client ----------------
function vFiche(c, closable = false) {
  const w = c.wake;
  const row = (icn, k, v) => v ? `<div class="flex items-start gap-3 py-3 border-t bd">${ic(icn, 'muted mt-0.5')}<div class="flex-1 min-w-0"><div class="text-xs muted">${k}</div><div class="text-[15px]">${v}</div></div></div>` : '';
  return `<div class="px-5 pt-5 pb-6">
    ${closable ? `<button class="btn-ghost h-9 px-2 -ml-2 mb-2" data-act="closeFiche">${ic('caret-left')}Retour</button>` : ''}
    <div class="flex flex-col items-center text-center gap-2 pb-5">${avatar(c, 'w-16 h-16 text-xl')}<h2 class="text-xl font-semibold">${nameOf(c)}</h2><div class="text-sm muted">${c.company ? esc(c.company) + ' · ' : ''}+${esc(c.phone)}</div>
      <span class="${['gagne', 'client'].includes(c.stage) ? 'chip-gold' : 'chip-mute'}">${esc(S.stages[c.stage] || c.stage)}</span></div>
    <div class="grid grid-cols-2 gap-2 pb-4"><button class="btn-gold" data-act="modal" data-k="pay">${ic('wallet', 'text-[18px]')}Paiement</button><button class="btn-soft" data-act="modal" data-k="edit">${ic('pencil-simple', 'text-[18px]')}Modifier</button></div>
    ${row('alarm', 'Prochaine relance', w ? `${w.due ? 'Aujourd’hui' : dShort(w.wakeDate)}<span class="block text-sm muted">${esc(w.reason)}</span>` : 'Aucune')}
    ${row('note', 'Devis', amountOf(c) ? `<span class="font-mono">${money(amountOf(c))}</span>` : '')}
    ${row('calendar-blank', 'A promis de revenir le', c.promiseDate ? dShort(c.promiseDate) : '')}
    ${row('clock-countdown', 'Fin de contrat', c.contractEnd ? dShort(c.contractEnd) : '')}
    ${row('chat-teardrop-text', 'Premier contact', dShort(c.createdAt))}
    ${row('pencil-simple', 'Notes', c.notes ? esc(c.notes) : '')}
    ${w ? `<div class="grid grid-cols-2 gap-2 pt-4 border-t bd">${w.due ? `<button class="btn-soft" data-act="relance" data-id="${c.id}">${ic('paper-plane-tilt', 'text-[18px]')}Relancer</button>` : ''}<button class="btn-ghost" data-act="snooze" data-id="${c.id}">${ic('clock-countdown', 'text-[18px]')}Dans 7 jours</button></div>` : ''}
  </div>`;
}

// ---------------- Clients ----------------
function vClients() {
  const q = ui.q.toLowerCase();
  const list = S.contacts.filter((c) => !q || `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(q)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return `<header class="px-4 pt-5 pb-3 flex items-center"><h1 class="text-2xl font-semibold tracking-tight">Clients</h1><button class="btn-soft h-9 w-9 px-0 ml-auto" data-act="modal" data-k="new" aria-label="Ajouter un client">${ic('plus')}</button></header>
    <label class="mx-4 mb-3 flex items-center gap-2 h-11 px-3 rounded-xl bg-black/[.04] dark:bg-white/[.06]">${ic('magnifying-glass', 'muted text-[18px]')}<input id="q" type="search" class="flex-1 bg-transparent outline-none text-[16px]" placeholder="Rechercher" value="${esc(ui.q)}" aria-label="Rechercher un client"></label>
    <div class="flex-1 overflow-y-auto pb-24 md:pb-2">${list.map((c) => `<button class="w-full flex items-center gap-3 px-4 py-3 text-left row-hover ${ui.sel === c.id ? 'sel' : ''}" data-act="openFiche" data-id="${c.id}">${avatar(c)}
      <span class="flex-1 min-w-0"><b class="block font-medium truncate">${nameOf(c)}</b><span class="block text-sm muted truncate">${esc([c.company, S.stages[c.stage]].filter(Boolean).join(' · '))}</span></span>
      <span class="text-sm font-mono shrink-0">${amountOf(c) ? money(amountOf(c)) : ''}</span></button>`).join('') || '<p class="px-4 py-8 text-center muted">Aucun client</p>'}</div>`;
}

// ---------------- Réglages ----------------
function vSettings() {
  const s = S.settings, b = S.business;
  const row = (k, icn, l, v) => `<button class="w-full flex items-center gap-3 px-4 min-h-14 border-t bd first:border-t-0 text-left row-hover" data-act="modal" data-k="${k}">${ic(icn, 'sub')}<span class="flex-1">${l}</span><span class="text-sm muted">${v ?? ''}</span>${ic('caret-right', 'text-[16px] muted')}</button>`;
  const sw = (k, icn, l, help) => `<label class="flex items-center gap-3 px-4 min-h-14 py-2 border-t bd first:border-t-0 cursor-pointer">${ic(icn, 'sub')}<span class="flex-1">${l}${help ? `<span class="block text-xs muted">${help}</span>` : ''}</span>
      <input type="checkbox" class="peer sr-only" data-set="${k}" ${s[k] ? 'checked' : ''}><span class="relative w-12 h-7 rounded-full bg-black/[.12] dark:bg-white/[.16] peer-checked:bg-flag-gold transition-colors after:absolute after:top-1 after:left-1 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"></span></label>`;
  const card = (title, inner) => `<h2 class="px-1 pt-6 pb-2 text-sm font-medium muted">${title}</h2><div class="rounded-2xl border bd panel overflow-hidden">${inner}</div>`;
  const themeBtn = (v, icn, l) => `<button class="flex-1 h-10 rounded-lg flex items-center justify-center gap-2 text-sm font-medium ${ui.theme === v ? 'bg-white dark:bg-night-3 shadow-soft' : 'muted'}" data-act="theme" data-v="${v}">${ic(icn, 'text-[18px]')}${l}</button>`;
  const pending = S.payments.filter((p) => p.status !== 'paye').length;
  return `<div class="max-w-2xl mx-auto px-4 md:px-8 py-6 md:py-10"><h1 class="text-2xl md:text-3xl font-semibold tracking-tight">Réglages</h1>
    ${card('Apparence', `<div class="p-2"><div class="flex gap-1 p-1 rounded-xl bg-black/[.05] dark:bg-white/[.06]">${themeBtn('auto', 'circle-half', 'Auto')}${themeBtn('light', 'sun', 'Clair')}${themeBtn('dark', 'moon', 'Sombre')}</div></div>`)}
    ${card('Entreprise', row('business', 'storefront', 'Profil', esc(b.name)) + row('catalog', 'package', 'Catalogue', `${(b.catalog || []).length} articles`) + row('payments', 'wallet', 'Paiements', pending ? `${pending} en attente` : ''))}
    ${card('Agent Kola', sw('autoReply', 'robot', 'Réponses automatiques', 'Prix, horaires, adresse, promesses') + sw('autoFollowUp', 'bell-ringing', 'Relances automatiques', 'Prévu pour l’API officielle WhatsApp') + row('briefing', 'sun', 'Message du matin', `${s.briefingHour} h`) + row('threshold', 'chart-line-up', 'Seuil gros devis', money(S.threshold.value)))}
    ${S.mode === 'demo' ? card('Démo', `<button class="w-full flex items-center gap-3 px-4 min-h-14 text-left row-hover" data-act="advance">${ic('fast-forward', 'sub')}<span class="flex-1">Passer au jour suivant</span><span class="text-sm muted">${dShort(S.now)}</span></button><button class="w-full flex items-center gap-3 px-4 min-h-14 border-t bd text-left row-hover" data-act="reset">${ic('arrow-counter-clockwise', 'sub')}<span class="flex-1">Remettre la démo à zéro</span></button>`)
      : card('WhatsApp', row('whatsapp', 'whatsapp-logo', 'Connexion', statusText()))}
    <p class="px-1 pt-4 text-xs muted">Kola par Flag Technology</p></div>`;
}

// ---------------- Fenêtres ----------------
function renderModal() {
  const m = $('#modal');
  const c = ui.sel && ui.sel !== 'new' ? C(ui.sel) : null;
  // Fiche sur petit et moyen écran : panneau par-dessus
  const ficheLayer = ui.fiche && c ? `<div class="2xl:hidden fixed inset-0 z-30 flex justify-end bg-black/30" data-act="closeFiche"><div class="w-full md:w-[380px] h-full panel overflow-y-auto shadow-pop" data-stop>${vFiche(c, true)}</div></div>` : '';
  const body = ui.modal ? modalBody(ui.modal, c) : '';
  m.innerHTML = ficheLayer + (body ? `<div class="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/40" data-act="closeModal"><div class="w-full md:max-w-md max-h-[92dvh] overflow-y-auto panel rounded-t-3xl md:rounded-2xl p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-pop" role="dialog" data-stop>
    <div class="md:hidden mx-auto mb-4 w-10 h-1 rounded-full bg-black/15 dark:bg-white/20"></div>${body}</div></div>` : '');
}
function modalBody(k, c) {
  const b = S.business, s = S.settings;
  const title = (t) => `<div class="flex items-center mb-4"><h3 class="text-lg font-semibold flex-1">${t}</h3><button class="btn-ghost h-9 w-9 px-0" data-act="closeModal" aria-label="Fermer">${ic('x')}</button></div>`;
  const f = (n, l, v = '', type = 'text', extra = '') => `<label class="block mb-3"><span class="lbl">${l}</span><input class="field" name="${n}" type="${type}" value="${esc(v)}" ${extra}></label>`;
  switch (k) {
    case 'pay': return title('Lien de paiement') + `<form id="payForm"><label class="block mb-3"><span class="lbl">Montant (F)</span><input class="field h-14 text-2xl font-mono text-center" name="amount" inputmode="numeric" value="${esc(c?.paymentDue?.amount || c?.quoteAmount || c?.estimate || '')}" required></label>
      <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/[.05] dark:bg-white/[.06] mb-4">${[['mtn', 'MTN MoMo'], ['orange', 'Orange Money']].map(([v, l], i) => `<label class="h-11 rounded-lg grid place-items-center font-medium cursor-pointer has-[:checked]:bg-white dark:has-[:checked]:bg-night-3 has-[:checked]:shadow-soft"><input class="sr-only" type="radio" name="operator" value="${v}" ${i ? '' : 'checked'}>${l}</label>`).join('')}</div>
      <button class="btn-gold w-full h-12">${icf('paper-plane-tilt', 'text-[18px]')}Envoyer le lien sur WhatsApp</button></form>`;
    case 'edit': return title('Modifier la fiche') + `<form id="editForm">${f('name', 'Nom', c.name)}${f('company', 'Entreprise', c.company)}${f('phone', 'Téléphone', c.phone, 'tel')}
      <label class="block mb-3"><span class="lbl">Étape</span><select class="field" name="stage">${Object.entries(S.stages).map(([v, l]) => `<option value="${v}" ${c.stage === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${f('quoteAmount', 'Montant du devis (F)', c.quoteAmount || '', 'text', 'inputmode="numeric"')}${f('promiseDate', 'A promis de revenir le', c.promiseDate || '', 'date')}${f('contractEnd', 'Fin de contrat', c.contractEnd || '', 'date')}
      <label class="block mb-4"><span class="lbl">Notes</span><textarea class="field h-auto py-2" name="notes" rows="3">${esc(c.notes || '')}</textarea></label>
      <div class="flex gap-2"><button class="btn-gold flex-1">Enregistrer</button><button type="button" class="btn-ghost" data-act="lost" data-id="${c.id}">Affaire perdue</button></div></form>`;
    case 'new': return title('Nouveau client') + `<form id="newForm">${f('name', 'Nom', '', 'text', 'required')}${f('phone', 'Téléphone WhatsApp', '', 'tel', 'required placeholder="6XX XX XX XX"')}${f('company', 'Entreprise')}${f('quoteAmount', 'Montant du devis (F)', '', 'text', 'inputmode="numeric"')}<button class="btn-gold w-full h-12 mt-1">Ajouter</button></form>`;
    case 'business': return title('Profil') + `<form id="bizForm">${f('name', 'Entreprise', b.name)}${f('ownerName', 'Votre prénom', b.ownerName)}${f('ownerPhone', 'Votre WhatsApp', b.ownerPhone, 'tel')}${f('address', 'Adresse', b.address)}${f('hours', 'Horaires', b.hours)}${f('mtnNumber', 'Numéro MTN MoMo', b.mtnNumber)}${f('orangeNumber', 'Numéro Orange Money', b.orangeNumber)}<button class="btn-gold w-full h-12 mt-1">Enregistrer</button></form>`;
    case 'catalog': return title('Catalogue') + `<form id="catForm"><label class="block mb-4"><span class="lbl">Un article par ligne : nom ; prix ; unité</span><textarea class="field h-auto py-2 font-mono text-sm" name="catalog" rows="8">${esc((b.catalog || []).map((i) => `${i.name} ; ${i.price}${i.unit ? ' ; ' + i.unit : ''}`).join('\n'))}</textarea></label><button class="btn-gold w-full h-12">Enregistrer</button></form>`;
    case 'briefing': { const n = S.log.find((l) => l.kind === 'notification' && l.text.startsWith('Bonjour')); return title('Message du matin') + `<div class="rounded-2xl px-4 py-3 bg-[#FFF6CC] border border-[#F1E29A] dark:bg-[#29240F] dark:border-[#3D3416] whitespace-pre-wrap text-[15px] leading-[21px] mb-4">${esc(n ? n.text : S.briefing.text)}</div>
      <form id="hourForm"><label class="block mb-4"><span class="lbl">Heure d’envoi sur votre WhatsApp</span><select class="field" name="h">${[5, 6, 7, 8, 9].map((h) => `<option value="${h}" ${s.briefingHour === h ? 'selected' : ''}>${h} h</option>`).join('')}</select></label><button class="btn-gold w-full h-12">Enregistrer</button></form>`; }
    case 'threshold': { const t = S.threshold; return title('Seuil gros devis') + `<p class="text-sm sub mb-4">Au-dessus de ce montant, Kola attend 30 jours avant de relancer.${t.source === 'auto' ? ` Calculé sur vos ${t.sample} devis.` : ''}</p>
      <form id="thForm"><input class="field h-14 text-2xl font-mono text-center mb-4" name="v" inputmode="numeric" value="${s.manualThreshold || t.value}" aria-label="Montant"><div class="flex gap-2"><button class="btn-gold flex-1">Enregistrer</button><button type="button" class="btn-ghost" data-act="autoTh">Automatique</button></div></form>`; }
    case 'payments': return title('Paiements') + (S.payments.length ? S.payments.map((p) => { const pc = C(p.contactId); return `<div class="flex items-center gap-3 py-3 border-t bd first:border-t-0"><div class="flex-1 min-w-0"><b class="block font-medium truncate">${pc ? nameOf(pc) : '—'}</b><span class="text-xs muted">${p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo'} · ${esc(p.ref)}</span></div>
      <span class="font-mono text-sm">${money(p.amount)}</span>${p.status === 'paye' ? '<span class="chip-gold">Reçu</span>' : `<button class="btn-soft h-8 px-3 text-sm" data-act="confirmPay" data-pid="${esc(p.id)}">Reçu ?</button>`}</div>`; }).join('') : '<p class="sub">Aucun lien envoyé. Créez-en un depuis la fiche d’un client.</p>');
    case 'whatsapp': { const w = S.whatsapp || {}; return title('Connexion WhatsApp') + (w.state === 'qr' && w.qrDataUrl ? `<img alt="QR de connexion WhatsApp" src="${esc(w.qrDataUrl)}" class="mx-auto w-60 h-60 rounded-2xl bg-white p-2 border bd"><p class="text-sm sub mt-4">Sur le téléphone de la PME : WhatsApp, Appareils connectés, Connecter un appareil, puis scannez.</p>` : `<p class="sub">${w.state === 'connecte' ? `Connecté via ${esc(w.driver)}${w.me ? ' sur le +' + esc(w.me) : ''}.` : `État : ${esc(w.state || 'arrêté')}. Regardez le terminal du serveur.`}</p>`); }
  }
  return '';
}

// ---------------- Événements ----------------
async function select(id, { fiche = false } = {}) {
  ui.sel = id; ui.draft = ''; ui.asClient = false; ui.fiche = fiche;
  ui.msgs = id && id !== 'new' ? await api.messages(id) : [];
  render();
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (e.target.closest('[data-stop]') && !e.target.closest('[data-stop] [data-act]')) return;
  const { act: a, id } = el.dataset;
  switch (a) {
    case 'open': select(id); break;
    case 'openFiche': select(id, { fiche: true }); break;
    case 'back': ui.sel = null; ui.fiche = false; render(); break;
    case 'fiche': if (ui.sel !== 'new') { ui.fiche = true; renderModal(); } break;
    case 'closeFiche': ui.fiche = false; renderModal(); break;
    case 'list': ui.list = el.dataset.v; render(); break;
    case 'modal': ui.modal = el.dataset.k; renderModal(); break;
    case 'closeModal': ui.modal = null; renderModal(); break;
    case 'as': ui.asClient = el.dataset.v === '1'; render(); break;
    case 'newProspect': select('new'); break;
    case 'relance': { const c = C(id); act(() => api.followUp(id, S.briefing.due.find((x) => x.id === id)?.suggestion), `Relance envoyée à ${c.name}`); break; }
    case 'useSug': ui.draft = S.briefing.due.find((x) => x.id === id)?.suggestion || ''; render(); $('#draft')?.focus(); break;
    case 'takeover': act(() => api.takeover(id), 'Vous avez la main'); break;
    case 'release': act(() => api.release(id), 'Kola reprend la conversation'); break;
    case 'snooze': act(() => api.snooze(id, 7), 'Relance dans 7 jours'); break;
    case 'lost': ui.modal = null; act(() => api.lost(id), 'Affaire marquée perdue'); break;
    case 'confirmPay': act(() => api.confirmPayment(el.dataset.pid), 'Paiement confirmé, reçu envoyé'); break;
    case 'autoTh': ui.modal = null; act(() => api.updateSettings({ manualThreshold: null }), 'Seuil calculé par Kola'); break;
    case 'advance': act(() => api.advance(1), 'Jour suivant'); break;
    case 'reset': ui.sel = null; act(() => api.reset(), 'Démo remise à zéro'); break;
    case 'theme': ui.theme = el.dataset.v; try { localStorage.setItem('kola-theme', ui.theme); } catch { /* rien */ } applyTheme(); render(); break;
    case 'scen': { const inp = $('#clientMsg'); inp.value = SCENARIOS[Number(el.dataset.i)][1]; inp.focus(); break; }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  if (e.target.id === 'draft') { ui.draft = e.target.value; e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (ui.modal) ui.modal = null; else if (ui.fiche) ui.fiche = false; else return; renderModal(); }
  if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'draft') { e.preventDefault(); $('#composer').requestSubmit(); }
});
document.addEventListener('change', (e) => { const t = e.target; if (t.dataset.set) act(() => api.updateSettings({ [t.dataset.set]: t.checked }), t.checked ? 'Activé' : 'Désactivé'); });
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, data = Object.fromEntries(new FormData(f));
  const num = (v) => Number(String(v || '').replace(/\D/g, '')) || null;
  const close = () => { ui.modal = null; };
  switch (f.id) {
    case 'composer': { const t = ui.draft.trim(); if (!t) return; const id = ui.sel; ui.draft = ''; act(() => api.send(id, t)); break; }
    case 'clientForm': {
      const text = $('#clientMsg').value.trim(); if (!text) return;
      const c = ui.sel !== 'new' && C(ui.sel);
      const phone = c ? c.phone : '2376' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
      act(async () => { const r = await api.inbound({ phone, name: c ? c.name : 'Nouveau prospect', text }); ui.sel = r.contact.id; ui.asClient = true; }); break;
    }
    case 'payForm': close(); act(() => api.paymentLink(ui.sel, { amount: num(data.amount), operator: data.operator, dueDate: isoDay(S.now) }), 'Lien de paiement envoyé'); break;
    case 'editForm': close(); act(() => api.updateContact(ui.sel, { ...data, quoteAmount: num(data.quoteAmount) }), 'Fiche enregistrée'); break;
    case 'newForm': close(); act(async () => { const c = await api.addContact({ ...data, quoteAmount: num(data.quoteAmount) }); ui.sel = c.id; }, 'Client ajouté'); break;
    case 'bizForm': close(); act(() => api.updateBusiness(data), 'Profil enregistré'); break;
    case 'catForm': { const catalog = String(data.catalog || '').split('\n').map((l) => l.split(';').map((x) => x.trim())).filter((p) => p[0] && num(p[1])).map(([name, price, unit]) => ({ name, price: num(price), unit: unit || '' })); close(); act(() => api.updateBusiness({ catalog }), 'Catalogue enregistré'); break; }
    case 'hourForm': close(); act(() => api.updateSettings({ briefingHour: Number(data.h) }), 'Enregistré'); break;
    case 'thForm': close(); act(() => api.updateSettings({ manualThreshold: num(data.v) }), 'Seuil enregistré'); break;
  }
});
const TABS = ['conversations', 'clients', 'reglages'];
function route() { const h = (location.hash || '').slice(1); ui.tab = TABS.includes(h) ? h : 'conversations'; ui.list = 'all'; ui.modal = null; if (ui.tab === 'reglages') { ui.sel = null; ui.fiche = false; } if (S) render(); }
window.addEventListener('hashchange', route);

(async () => {
  try {
    applyTheme();
    api = MODE === 'server' ? (await import('./backend-http.js')).createHttpBackend() : await (await import('./backend-local.js')).createLocalBackend();
    route(); await refresh();
    if (!ui.sel && ui.tab === 'conversations' && matchMedia('(min-width: 768px)').matches) { const first = inboxRows()[0]; if (first) await select(first.id); }
    if (MODE === 'server') setInterval(() => { if (!ui.busy && !ui.modal && !document.activeElement?.matches('input,textarea,select')) refresh().catch(() => {}); }, 4000);
  } catch (e) { $('#app').innerHTML = `<div class="m-auto text-center px-6"><p class="font-medium">Kola n’a pas pu démarrer</p><p class="text-sm muted mt-1">${esc(e.message)}</p></div>`; console.error(e); }
})();
