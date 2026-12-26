// Kola — serveur : relie WhatsApp (Baileys ou whatsapp-web.js), le cœur Kola et le tableau de bord.
// Lancement : npm install && npm start, puis ouvrir http://localhost:3000 et scanner le QR.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Kola, emptyState } from '../core/kola.js';
import { viewState } from '../core/view.js';
import { createAI } from '../core/ai.js';
import { ManualPaymentProvider } from '../core/payments.js';
import { createWhatsApp } from '../whatsapp/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
loadEnv(path.join(ROOT, '.env'));
const PORT = Number(process.env.PORT || 3000);
const DB = process.env.KOLA_DB || path.join(ROOT, 'data', 'kola-db.json');
const APP_URL = process.env.APP_URL || `http://localhost:${PORT}`;
const PASSWORD = process.env.KOLA_PASSWORD || '';
const TEST_MODE = process.env.KOLA_TEST_MODE === '1';

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
function loadState() {
  try { return { ...emptyState(), ...JSON.parse(fs.readFileSync(DB, 'utf8')) }; } catch { return emptyState(); }
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DB), { recursive: true });
    fs.writeFileSync(DB + '.tmp', JSON.stringify(kola.state, null, 1));
    fs.renameSync(DB + '.tmp', DB);
  }, 300);
}

const wa = await createWhatsApp(process.env.WA_DRIVER || 'baileys');
const state = loadState();
state.settings.appUrl = APP_URL;
const kola = new Kola({
  state, whatsapp: wa,
  ai: createAI({ provider: process.env.AI_PROVIDER, apiKey: process.env.AI_API_KEY, model: process.env.AI_MODEL }),
  payments: new ManualPaymentProvider({ baseUrl: APP_URL }),
  onChange: save,
});

let qrDataUrl = null;
wa.on('qr', async (qr) => {
  try {
    const QR = (await import('qrcode')).default;
    qrDataUrl = await QR.toDataURL(qr, { margin: 1, width: 280 });
    console.log('\nScannez ce QR avec WhatsApp > Appareils connectés > Connecter un appareil :\n');
    console.log(await QR.toString(qr, { type: 'terminal', small: true }));
  } catch { console.log('QR reçu : ouvrez le tableau de bord pour le scanner.'); }
});
wa.on('ready', (me) => { qrDataUrl = null; console.log(`WhatsApp connecté (${wa.driver}) : +${me}`); });
wa.on('disconnected', (d) => console.log('WhatsApp déconnecté', d));
wa.on('error', (e) => console.error('WhatsApp :', e.message));
wa.on('message', async (m) => {
  try { const r = await kola.handleInbound(m); console.log(`← +${m.phone} [${r.analysis.intent}]${r.handoff ? ' → passage de main' : ''}`); save(); }
  catch (e) { console.error('Traitement du message :', e); }
});
wa.start().catch((e) => console.error('Démarrage WhatsApp impossible :', e.message));
setInterval(() => kola.tick().then((d) => d.length && save()).catch((e) => console.error(e)), 60_000);

// ---------------- HTTP ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const readBody = (req) => new Promise((ok, ko) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 1e6) req.destroy(); }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { ko(e); } }); });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function authorized(req) {
  if (!PASSWORD) return true;
  const h = req.headers.authorization || '';
  const [, b64] = h.split(' ');
  const [, pw] = Buffer.from(b64 || '', 'base64').toString().split(':');
  return pw === PASSWORD;
}
function view() {
  return viewState(kola, { mode: 'server', testMode: TEST_MODE, whatsapp: { ...wa.status(), qr: undefined, qrDataUrl } });
}

const routes = [
  ['GET', /^\/api\/state$/, () => view()],
  ['GET', /^\/api\/contacts\/([\w-]+)\/messages$/, (id) => kola.messagesOf(id)],
  ['POST', /^\/api\/contacts$/, (_, b) => kola.addContact(b)],
  ['PATCH', /^\/api\/contacts\/([\w-]+)$/, (id, b) => kola.updateContact(id, b)],
  ['POST', /^\/api\/contacts\/([\w-]+)\/send$/, (id, b) => kola.sendMessage(id, b.text, { by: 'humain' })],
  ['POST', /^\/api\/contacts\/([\w-]+)\/follow-up$/, (id, b) => kola.sendFollowUp(id, b.text)],
  ['POST', /^\/api\/contacts\/([\w-]+)\/takeover$/, (id) => kola.takeOver(id)],
  ['POST', /^\/api\/contacts\/([\w-]+)\/release$/, (id) => kola.release(id)],
  ['POST', /^\/api\/contacts\/([\w-]+)\/snooze$/, (id, b) => kola.snooze(id, Number(b.days || 3))],
  ['POST', /^\/api\/contacts\/([\w-]+)\/lost$/, (id) => kola.markLost(id)],
  ['POST', /^\/api\/contacts\/([\w-]+)\/payment-link$/, (id, b) => kola.createPaymentLink(id, b)],
  ['POST', /^\/api\/payments\/([\w-]+)\/confirm$/, (id) => kola.confirmPayment(id)],
  ['PATCH', /^\/api\/business$/, (_, b) => Object.assign(kola.state.business, b)],
  ['PATCH', /^\/api\/settings$/, (_, b) => { const allowed = ['autoReply', 'autoFollowUp', 'briefingHour', 'thresholdMultiplier', 'manualThreshold', 'plan']; for (const k of allowed) if (k in b) kola.state.settings[k] = b[k]; return kola.state.settings; }],
  ['POST', /^\/api\/briefing\/send$/, async () => { const b = kola.briefing(); await kola.notifyOwner(b.text); return { ok: true }; }],
  ['POST', /^\/api\/test\/inbound$/, (_, b) => { if (!TEST_MODE) throw Object.assign(new Error('Mode test désactivé (KOLA_TEST_MODE=1)'), { code: 403 }); return kola.handleInbound(b); }],
];

function payPage(ref) {
  const p = kola.state.payments.find((x) => x.id === ref);
  const b = kola.state.business;
  if (!p) return '<!doctype html><meta charset="utf-8"><p>Lien de paiement introuvable.</p>';
  const op = p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo';
  const amount = p.amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Paiement ${esc(b.name)}</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f5f6f4;color:#10201e;display:grid;place-items:center;min-height:100vh}main{background:#fff;border:1px solid #e1e6e3;border-radius:18px;padding:28px;max-width:380px;width:calc(100% - 32px)}h1{font-size:15px;color:#5d6b68;font-weight:600;margin:0}b.a{display:block;font-size:36px;margin:6px 0 18px}dl{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;margin:0}dt{color:#5d6b68}dd{margin:0;font-weight:600}p{color:#5d6b68;font-size:14px}.ok{color:#0f766e;font-weight:600}</style></head>
<body><main><h1>${esc(b.name)} · ${esc(p.label)}</h1><b class="a">${amount} F</b><dl><dt>Moyen</dt><dd>${op}</dd><dt>Numéro</dt><dd>${esc(p.merchantNumber || 'communiqué par le vendeur')}</dd><dt>Référence</dt><dd>${esc(p.ref)}</dd></dl>
${p.status === 'paye' ? '<p class="ok">Paiement reçu. Merci !</p>' : `<p>Envoyez ${amount} F par ${op} au numéro ci-dessus en indiquant la référence. Le vendeur confirme la réception.</p>`}</main></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/pay/')) return send(res, 200, payPage(decodeURIComponent(url.pathname.slice(5))), MIME['.html']);
    if (!authorized(req)) { res.writeHead(401, { 'www-authenticate': 'Basic realm="Kola"' }); return res.end('Mot de passe requis'); }
    for (const [method, re, fn] of routes) {
      const m = url.pathname.match(re);
      if (m && req.method === method) {
        const body = ['POST', 'PATCH'].includes(method) ? await readBody(req) : {};
        const out = await fn(m[1], body);
        save();
        return send(res, 200, out ?? { ok: true });
      }
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Route inconnue' });
    // Fichiers : / → src/web, /core → src/core
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    const base = rel.startsWith('/core/') ? path.join(ROOT, 'src') : path.join(ROOT, 'src', 'web');
    const file = path.normalize(path.join(base, rel));
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'Introuvable', 'text/plain');
    let content = fs.readFileSync(file);
    if (file.endsWith('index.html')) content = content.toString().replace('content="demo"', 'content="server"');
    return send(res, 200, content, MIME[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    console.error(e);
    return send(res, e.code === 403 ? 403 : 400, { error: e.message });
  }
});
server.listen(PORT, () => {
  console.log(`Kola tourne sur ${APP_URL} (WhatsApp : ${wa.driver}, IA : ${kola.ai.name})`);
  if (!PASSWORD) console.log('Astuce : définissez KOLA_PASSWORD dans .env avant de mettre Kola en ligne.');
});
