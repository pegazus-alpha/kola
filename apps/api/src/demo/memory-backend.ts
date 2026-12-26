// Aperçu sans serveur : la même API que Fastify, tenue en mémoire dans le navigateur.
// Le moteur de relances, la lecture des messages et les fiches sont ceux de @kola/core ;
// seuls WhatsApp et le modèle d'IA sont simulés, et l'aperçu le dit à l'écran.
import {
  addDays,
  applyInbound,
  applyManualEdit,
  applyOutbound,
  bigQuoteThreshold,
  classifyMessage,
  detectHandoffTopic,
  HANDOFF_TOPICS,
  holdingMessage,
  formatFCFA,
  formatPhone,
  isoDay,
  normalize,
  normalizePhone,
  ownerIntent,
  reportPeriod,
  weeklyReport,
  type Author,
  type ContactPatch,
  type OwnerAnswer,
  type PaymentMethod,
} from '@kola/core';
import { PROVIDERS } from '../ai/providers.js';
import { DEMO_ASSISTANT, DEMO_CATALOG, DEMO_KNOWLEDGE, DEMO_ORGANIZATION, DEMO_SCRIPTS } from '../db/demo-data.js';
import type { Contact, Message, Organization, Payment } from '../db/schema.js';
import { DEFAULT_ORG_SETTINGS, orgSettings } from '../db/settings.js';
import { ACCEPTED_FILES, extractText } from '../modules/knowledge/extract.js';
import { parseReply } from '../modules/assistant/prompt.js';
import { contactView, messageView, toState, type ContactView } from '../modules/contacts/view.js';

export class DemoError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const ORG_ID = 'demo-org';
let seq = 0;
const uid = () => `demo-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

interface State {
  org: Organization;
  catalog: { name: string; price: number; unit: string }[];
  contacts: Contact[];
  messages: (Message & { seq: number })[];
  payments: Payment[];
  knowledge: {
    id: string;
    kind: 'texte' | 'fichier';
    title: string;
    text: string;
    filename: string | null;
    sizeBytes: number | null;
    createdAt: Date;
  }[];
  whatsapp: { state: 'arrete' | 'qr' | 'connecte'; driver: 'baileys' | 'wwebjs' };
}

function newContact(phone: string, now: Date, values: Partial<Contact> = {}): Contact {
  return {
    id: uid(),
    organizationId: ORG_ID,
    phone,
    name: '',
    company: '',
    notes: '',
    source: 'whatsapp',
    stage: 'nouveau',
    lastIntent: 'nouveau',
    quoteAmount: null,
    quoteSentAt: null,
    promiseDate: null,
    contractEnd: null,
    paymentDue: null,
    snoozedUntil: null,
    cooldownUntil: null,
    manualWake: null,
    followUpsWithoutReply: 0,
    handoff: null,
    lastInboundAt: null,
    lastOutboundAt: null,
    lastSeenAt: null,
    createdAt: now,
    updatedAt: now,
    ...values,
  };
}

/** Patch du moteur appliqué à une fiche en mémoire (dates ISO → Date, jours en AAAA-MM-JJ). */
function apply(c: Contact, p: ContactPatch | Partial<Contact>) {
  const dates = ['quoteSentAt', 'lastInboundAt', 'lastOutboundAt', 'lastSeenAt'] as const;
  const days = ['promiseDate', 'contractEnd', 'snoozedUntil', 'cooldownUntil', 'manualWake'] as const;
  const row = { ...p } as Record<string, unknown>;
  for (const k of dates) if (k in row) row[k] = row[k] == null ? null : new Date(row[k] as string);
  for (const k of days) if (k in row) row[k] = row[k] == null ? null : isoDay(row[k] as string);
  Object.assign(c, row, { updatedAt: new Date() });
}

/** Modèle d'IA simulé : il répond à partir du catalogue, des connaissances et des consignes. */
function simulatedReply(s: State, question: string): string {
  const q = normalize(question);
  const org = s.org;
  if (/(patron|responsable|humain|quelqu'un|reduction|remise|rabais|negoci|plainte|pas content|arnaque)/.test(q))
    return `[HUMAIN] Je transmets votre demande à ${org.ownerName || 'notre responsable'}, qui vous répond très vite.`;
  const item = s.catalog.find((it) =>
    normalize(it.name)
      .split(' ')
      .filter((w) => w.length > 3)
      .some((w) => q.includes(w)),
  );
  if (item) {
    const qty = Number(q.match(/(\d[\d ]*)\s*(sacs?|barres?|feuilles?|m2|m²|seaux?|pieces?|unites?)?/)?.[1]?.replace(/\s/g, '') ?? 0);
    const unit = `${formatFCFA(item.price)}${item.unit ? ` ${item.unit}` : ''}`;
    return qty > 0
      ? `${item.name} : ${unit}. Pour ${qty}, cela fait ${formatFCFA(qty * item.price)}. Je vous envoie le devis et le lien de paiement ?`
      : `${item.name} : ${unit}. Combien vous en faut-il ? Je vous prépare le devis.`;
  }
  if (/(livr|transport|deplac)/.test(q)) {
    const k = s.knowledge.find((x) => /livr/i.test(x.title + x.text));
    return k ? k.text.split('\n').slice(0, 2).join(' ') : 'Nous livrons dans toute la ville. Dans quel quartier êtes-vous ?';
  }
  if (/(horaire|ouvert|heure|ferme)/.test(q))
    return `Nous sommes ouverts ${org.hours || 'du lundi au samedi'}. ${org.address ? `Adresse : ${org.address}.` : ''}`.trim();
  if (/(payer|paiement|momo|orange money)/.test(q)) return 'Pour le paiement, Paul vous répond directement.';
  if (/(prix|combien|tarif|cout)/.test(q))
    return `Voici nos prix : ${s.catalog.map((i) => `${i.name} ${formatFCFA(i.price)}`).join(', ')}. Lequel vous intéresse ?`;
  if (/^(bonjour|bonsoir|salut|allo|hello)/.test(q))
    return `Bonjour, ici ${org.assistantName || 'l’assistant'} de ${org.name}. Que puis-je faire pour vous ?`;
  // Sinon, la phrase des documents appris qui partage le plus de mots avec la question.
  const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  let best = { score: 0, sentence: '' };
  for (const k of s.knowledge)
    for (const sentence of k.text.split(/(?<=[.!?])\s+|\n+/)) {
      const score = normalize(sentence)
        .split(/[^a-z0-9]+/)
        .filter((w) => words.has(w)).length;
      if (score > best.score) best = { score, sentence: sentence.trim() };
    }
  if (best.score >= 2) return best.sentence;
  return 'Merci pour votre message. Pouvez-vous me préciser le produit et la quantité qu’il vous faut ?';
}

export function createDemoBackend(today = new Date()) {
  const s: State = {
    org: {
      id: ORG_ID,
      ...DEMO_ORGANIZATION,
      ownerPhone: '690 11 22 33',
      settings: { ...DEFAULT_ORG_SETTINGS, demoMode: true },
      ...DEMO_ASSISTANT,
      createdAt: addDays(today, -60),
    },
    catalog: DEMO_CATALOG.map((x) => ({ ...x })),
    contacts: [],
    messages: [],
    payments: [],
    knowledge: DEMO_KNOWLEDGE.map((k) => ({
      id: uid(),
      kind: 'texte',
      title: k.title,
      text: k.text,
      filename: null,
      sizeBytes: null,
      createdAt: today,
    })),
    whatsapp: { state: 'arrete', driver: 'baileys' },
  };
  let clock = today;
  const now = () => clock;

  const find = (id: string) => {
    const c = s.contacts.find((x) => x.id === id);
    if (!c) throw new DemoError(404, 'Client introuvable');
    return c;
  };
  const threshold = () =>
    bigQuoteThreshold(
      s.contacts.filter((c) => c.quoteAmount != null).map((c) => c.quoteAmount!),
      s.org.settings,
    ).value;
  const last = (id: string) =>
    s.messages.filter((m) => m.contactId === id).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime() || b.seq - a.seq)[0] ?? null;
  const view = (c: Contact): ContactView => contactView(c, { now: now(), threshold: threshold(), org: s.org, lastMessage: last(c.id) });
  const list = () => [...s.contacts].sort((a, b) => a.name.localeCompare(b.name)).map(view);
  const conversations = () =>
    list()
      .filter((c) => c.lastMessage && c.stage !== 'perdu')
      .sort((a, b) => {
        const w = (x: ContactView) => (x.handoff && !x.handoff.answered ? 1 : 0);
        return w(b) - w(a) || b.lastMessage!.sentAt.localeCompare(a.lastMessage!.sentAt);
      });
  const todayList = () =>
    list()
      .filter((c) => c.wake?.due)
      .sort((a, b) => a.wake!.level - b.wake!.level || b.wake!.overdueDays - a.wake!.overdueDays);

  function record(c: Contact, direction: 'in' | 'out', author: Author, body: string) {
    const m = {
      id: uid(),
      organizationId: ORG_ID,
      contactId: c.id,
      direction,
      author,
      body,
      intent: null,
      delivered: true,
      error: null,
      sentAt: now(),
      seq: ++seq,
    };
    s.messages.push(m);
    return m;
  }
  function send(c: Contact, body: string, author: Exclude<Author, 'client'> = 'humain') {
    const m = record(c, 'out', author, body);
    apply(c, applyOutbound(toState(c), body, author, now()));
    return { message: messageView(m), contact: view(c) };
  }
  function receive(phone: string, body: string, name?: string) {
    const p = normalizePhone(phone);
    if (!p) throw new DemoError(400, 'Numéro de téléphone invalide');
    let c = s.contacts.find((x) => x.phone === p);
    const isNew = !c;
    if (!c) s.contacts.push((c = newContact(p, now(), { name: name ?? '' })));
    const analysis = classifyMessage(body, now());
    record(c, 'in', 'client', body);
    const patch = applyInbound(toState(c), analysis, now(), isNew);
    if (!c.name && name) patch.name = name;
    apply(c, patch);
    return c;
  }

  // Les échanges de démonstration sont rejoués comme sur le serveur.
  for (const sc of DEMO_SCRIPTS) {
    let c: Contact | undefined;
    for (const [days, dir, text, by] of sc.events) {
      clock = addDays(today, days);
      clock.setHours(10, 15, 0, 0);
      if (dir === 'in') c = receive(sc.phone, text, sc.name);
      else if (c) send(c, text, by ?? 'humain');
    }
    clock = today;
    if (!c) continue;
    apply(c, { name: sc.name, company: sc.company });
    if (sc.stage) apply(c, { stage: sc.stage });
    if (sc.contractEndIn) apply(c, { contractEnd: isoDay(addDays(today, sc.contractEndIn)) });
    if (sc.paymentDue)
      apply(c, {
        paymentDue: { amount: sc.paymentDue.amount, dueDate: isoDay(addDays(today, sc.paymentDue.inDays)), status: 'en_attente' },
        stage: 'gagne',
        quoteAmount: null,
        lastIntent: 'promesse_datee',
        promiseDate: null,
      });
  }
  clock = today;
  const tick = () => (clock = new Date());

  /** Message d'un client sur le WhatsApp simulé : la fiche se met à jour, puis l'assistant répond. */
  function clientWrites(phone: string, body: string, name?: string) {
    const c = receive(phone, body, name);
    const settings = orgSettings(s.org);
    if (c.handoff || !settings.autoReply) return view(c);
    const handOver = (reason: string, text: string) => {
      send(c, text, 'agent');
      apply(c, { handoff: { reason, at: now().toISOString(), by: 'agent', answered: false } });
    };
    const topic = detectHandoffTopic(body, settings.handoff);
    if (topic) {
      handOver(HANDOFF_TOPICS[topic].label, holdingMessage(topic, s.org.ownerName));
      return view(c);
    }
    const { text, handoff, profile } = parseReply(simulatedReply(s, body));
    if (profile?.entreprise && !c.company) c.company = profile.entreprise;
    if (handoff) handOver('Question à traiter par vous', text);
    else if (text) send(c, text, 'agent');
    return view(c);
  }

  function ownerAsk(question: string): OwnerAnswer {
    const intent = ownerIntent(question);
    const who = (c: ContactView) => c.name || formatPhone(c.phone);
    if (intent === 'relances') {
      const due = todayList();
      return {
        intent,
        text: due.length
          ? `${due.length} ${due.length > 1 ? 'clients à relancer' : 'client à relancer'} aujourd’hui.`
          : 'Personne à relancer aujourd’hui.',
        items: due.map((c) => ({ contactId: c.id, name: who(c), detail: c.wake!.reason, followUp: !!c.suggestion })),
        report: null,
      };
    }
    if (intent === 'attente') {
      const waiting = conversations().filter((c) => c.handoff && !c.handoff.answered);
      return {
        intent,
        text: waiting.length
          ? `${waiting.length} ${waiting.length > 1 ? 'clients attendent' : 'client attend'} votre réponse.`
          : 'Personne n’attend de réponse de votre part.',
        items: waiting.map((c) => ({ contactId: c.id, name: who(c), detail: `« ${c.lastMessage?.body ?? ''} »`, followUp: false })),
        report: null,
      };
    }
    if (intent === 'paiements') {
      const due = list().filter((c) => c.paymentDue?.status === 'en_attente');
      const total = due.reduce((n, c) => n + c.paymentDue!.amount, 0);
      return {
        intent,
        text: due.length ? `${formatFCFA(total)} en attente de paiement.` : 'Aucun paiement en attente.',
        items: due.map((c) => ({ contactId: c.id, name: who(c), detail: `${formatFCFA(c.paymentDue!.amount)} attendus`, followUp: !!c.suggestion })),
        report: null,
      };
    }
    if (intent === 'devis') {
      const open = list()
        .filter((c) => c.quoteAmount != null && c.stage !== 'perdu' && c.stage !== 'client')
        .sort((a, b) => b.quoteAmount! - a.quoteAmount!);
      return {
        intent,
        text: open.length
          ? `${open.length} devis en cours, ${formatFCFA(open.reduce((n, c) => n + c.quoteAmount!, 0))} au total.`
          : 'Aucun devis en cours.',
        items: open.map((c) => ({ contactId: c.id, name: who(c), detail: `Devis de ${formatFCFA(c.quoteAmount)}`, followUp: !!c.suggestion })),
        report: null,
      };
    }
    if (intent === 'rapport') {
      const { from, to } = reportPeriod(now());
      return {
        intent,
        text: 'Votre semaine avec Kola.',
        items: [],
        report: weeklyReport({
          from,
          to,
          contacts: s.contacts,
          messages: s.messages,
          payments: s.payments,
          handoffs: conversations().filter((c) => c.handoff && !c.handoff.answered).length,
          dueToday: todayList().length,
        }),
      };
    }
    const named = list().filter((c) => c.name && normalize(question).includes(normalize(c.name).replace(/^(m|mme)\.? /, '')));
    if (named.length) {
      const c = named[0]!;
      return {
        intent,
        text: `${who(c)}${c.company ? ` (${c.company})` : ''} : ${c.quoteAmount ? `devis de ${formatFCFA(c.quoteAmount)}. ` : ''}${c.lastMessage ? `Dernier message : « ${c.lastMessage.body} »` : ''}`,
        items: [{ contactId: c.id, name: who(c), detail: c.wake?.reason ?? 'Fiche à jour', followUp: !!c.suggestion }],
        report: null,
      };
    }
    return {
      intent,
      text: 'Demandez par exemple : qui relancer aujourd’hui, qui attend une réponse, les paiements en attente, les devis en cours ou le rapport de la semaine.',
      items: [],
      report: null,
    };
  }

  const orgView = () => json({ ...s.org, catalog: s.catalog });
  const knowledgeView = () =>
    s.knowledge.map((k) => ({
      id: k.id,
      kind: k.kind,
      title: k.title,
      filename: k.filename,
      sizeBytes: k.sizeBytes,
      chars: k.text.length,
      createdAt: k.createdAt.toISOString(),
    }));
  // Dans l'aperçu, aucune clé n'est enregistrée ni vérifiée : l'IA est simulée, et l'écran le dit.
  const aiView = () => ({ configured: false, keyRejected: false, provider: null, baseUrl: null, model: null, keyHint: null, simulated: true });
  const noKeysHere = () => {
    throw new DemoError(400, 'Dans l’aperçu, aucune clé n’est vérifiée. Sur votre serveur, Kola interroge vraiment le fournisseur avec votre clé.');
  };
  const waView = () => ({
    state: s.whatsapp.state,
    driver: s.whatsapp.driver,
    phone: s.whatsapp.state === 'connecte' ? '237690112233' : null,
    qr: s.whatsapp.state === 'qr' ? QR : null,
    error: null,
    simulated: true,
  });
  const session = {
    user: { id: 'demo-user', email: 'demo@kola.app', name: 'Paul' },
    organization: { id: ORG_ID, name: s.org.name },
    role: 'owner' as const,
    isAdmin: true,
  };

  type Body = Record<string, unknown>;
  const routes: [string, RegExp, (m: string[], b: Body) => unknown][] = [
    ['GET', /^\/api\/auth\/me$/, () => session],
    ['POST', /^\/api\/auth\/(login|signup)$/, () => session],
    ['POST', /^\/api\/auth\/logout$/, () => undefined],
    ['GET', /^\/api\/conversations$/, () => conversations()],
    ['GET', /^\/api\/today$/, () => todayList()],
    ['GET', /^\/api\/contacts$/, () => list()],
    [
      'POST',
      /^\/api\/contacts$/,
      (_, b) => {
        const phone = normalizePhone(String(b.phone ?? ''));
        if (!phone) throw new DemoError(400, 'Numéro de téléphone invalide');
        if (s.contacts.some((c) => c.phone === phone)) throw new DemoError(400, 'Ce numéro a déjà une fiche');
        const quote = (b.quoteAmount as number | undefined) ?? null;
        const c = newContact(phone, now(), {
          name: String(b.name ?? '').trim(),
          company: String(b.company ?? '').trim(),
          notes: String(b.notes ?? ''),
          source: 'manuel',
          quoteAmount: quote,
          quoteSentAt: quote ? now() : null,
          stage: quote ? 'devis' : 'nouveau',
        });
        s.contacts.push(c);
        return view(c);
      },
    ],
    [
      'GET',
      /^\/api\/contacts\/([^/]+)$/,
      ([, id]) => {
        const c = find(id!);
        const thread = s.messages.filter((m) => m.contactId === c.id).sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime() || a.seq - b.seq);
        return { contact: view(c), messages: thread.map(messageView) };
      },
    ],
    [
      'PATCH',
      /^\/api\/contacts\/([^/]+)$/,
      ([, id], b) => {
        const c = find(id!);
        if (b.phone !== undefined) {
          const p = normalizePhone(String(b.phone));
          if (!p) throw new DemoError(400, 'Numéro de téléphone invalide');
          c.phone = p;
        }
        if (b.company !== undefined) c.company = String(b.company).trim();
        if (b.notes !== undefined) c.notes = String(b.notes);
        const keys = ['name', 'stage', 'quoteAmount', 'promiseDate', 'contractEnd'] as const;
        const patch = Object.fromEntries(keys.filter((k) => b[k] !== undefined).map((k) => [k, b[k]])) as ContactPatch;
        apply(c, applyManualEdit(toState(c), patch, now()));
        return view(c);
      },
    ],
    ['POST', /^\/api\/contacts\/([^/]+)\/messages$/, ([, id], b) => send(find(id!), String(b.body))],
    [
      'POST',
      /^\/api\/contacts\/([^/]+)\/follow-up$/,
      ([, id], b) => {
        const c = find(id!);
        const text = String(b.body ?? '').trim() || view(c).suggestion;
        if (!text) throw new DemoError(400, 'Aucune relance prévue pour ce client aujourd’hui');
        return send(c, text, 'relance');
      },
    ],
    [
      'POST',
      /^\/api\/contacts\/([^/]+)\/snooze$/,
      ([, id], b) => {
        const c = find(id!);
        apply(c, { snoozedUntil: isoDay(addDays(now(), Number(b.days) || 3)), manualWake: null });
        return view(c);
      },
    ],
    ['POST', /^\/api\/contacts\/([^/]+)\/lost$/, ([, id]) => (apply(find(id!), { stage: 'perdu' }), view(find(id!)))],
    [
      'POST',
      /^\/api\/contacts\/([^/]+)\/takeover$/,
      ([, id]) => (
        apply(find(id!), { handoff: { reason: 'Repris par vous', at: now().toISOString(), by: 'humain', answered: true } }),
        view(find(id!))
      ),
    ],
    ['POST', /^\/api\/contacts\/([^/]+)\/release$/, ([, id]) => (apply(find(id!), { handoff: null }), view(find(id!)))],
    [
      'POST',
      /^\/api\/contacts\/([^/]+)\/payment-expected$/,
      ([, id], b) => {
        const c = find(id!);
        apply(c, {
          paymentDue: { amount: Number(b.amount), dueDate: isoDay(String(b.dueDate)), status: 'en_attente' },
          ...(c.stage !== 'client' && { stage: 'gagne' }),
        });
        return view(c);
      },
    ],
    [
      'POST',
      /^\/api\/contacts\/([^/]+)\/paid$/,
      ([, id], b) => {
        const c = find(id!);
        s.payments.unshift({
          id: uid(),
          organizationId: ORG_ID,
          contactId: c.id,
          amount: Number(b.amount),
          method: b.method as PaymentMethod,
          paidAt: now(),
          createdAt: now(),
        });
        apply(c, { paymentDue: null, stage: 'client', quoteAmount: null, quoteSentAt: null, promiseDate: null, lastIntent: null });
        return view(c);
      },
    ],
    ['GET', /^\/api\/payments$/, () => json(s.payments)],
    ['GET', /^\/api\/organization$/, () => orgView()],
    [
      'PATCH',
      /^\/api\/organization$/,
      (_, b) => {
        const { settings, ...rest } = b as { settings?: Partial<typeof s.org.settings> };
        Object.assign(s.org, rest);
        if (settings) {
          const cur = orgSettings(s.org);
          s.org.settings = {
            ...cur,
            ...settings,
            handoff: settings.handoff
              ? { topics: { ...cur.handoff.topics, ...settings.handoff.topics }, custom: settings.handoff.custom }
              : cur.handoff,
          };
          if (settings.demoMode === false) s.contacts = s.contacts.filter((c) => c.source !== 'demo');
        }
        return orgView();
      },
    ],
    ['PUT', /^\/api\/organization\/catalog$/, (_, b) => (s.catalog = json(b as unknown as State['catalog']))],
    ['GET', /^\/api\/assistant\/providers$/, () => ({ providers: PROVIDERS, acceptedFiles: ACCEPTED_FILES })],
    ['GET', /^\/api\/assistant\/settings$/, () => aiView()],
    ['PUT', /^\/api\/assistant\/settings$/, noKeysHere],
    ['POST', /^\/api\/assistant\/models$/, noKeysHere],
    [
      'PATCH',
      /^\/api\/assistant\/profile$/,
      (_, b) => {
        if (typeof b.assistantName === 'string') s.org.assistantName = b.assistantName;
        if (typeof b.assistantInstructions === 'string') s.org.assistantInstructions = b.assistantInstructions;
        return { assistantName: s.org.assistantName, assistantInstructions: s.org.assistantInstructions };
      },
    ],
    [
      'POST',
      /^\/api\/assistant\/chat$/,
      (_, b) => {
        const turns = b.messages as { role: string; content: string }[];
        const q = [...turns].reverse().find((t) => t.role === 'user')?.content ?? '';
        const topic = detectHandoffTopic(q, orgSettings(s.org).handoff);
        if (topic) return { text: holdingMessage(topic, s.org.ownerName), handoff: true, profile: null, sources: [], model: 'IA simulée' };
        const { text, handoff, profile } = parseReply(simulatedReply(s, q));
        const sources = handoff ? [] : s.knowledge.filter((k) => /livr/i.test(q) && /livr/i.test(k.title)).map((k) => k.title);
        return { text, handoff, profile, sources, model: 'IA simulée' };
      },
    ],
    ['GET', /^\/api\/knowledge$/, () => knowledgeView()],
    [
      'GET',
      /^\/api\/knowledge\/([^/]+)$/,
      ([, id]) => {
        const k = s.knowledge.find((x) => x.id === id);
        if (!k) throw new DemoError(404, 'Source introuvable');
        return { ...knowledgeView().find((x) => x.id === id), excerpt: k.text.slice(0, 2500) };
      },
    ],
    [
      'POST',
      /^\/api\/knowledge\/text$/,
      (_, b) => {
        const text = String(b.text ?? '').trim();
        s.knowledge.unshift({
          id: uid(),
          kind: 'texte',
          title: String(b.title || text.slice(0, 40)),
          text,
          filename: null,
          sizeBytes: null,
          createdAt: now(),
        });
        return knowledgeView()[0];
      },
    ],
    ['DELETE', /^\/api\/knowledge\/([^/]+)$/, ([, id]) => void (s.knowledge = s.knowledge.filter((k) => k.id !== id))],
    ['POST', /^\/api\/owner\/ask$/, (_, b) => ownerAsk(String(b.question ?? ''))],
    ['GET', /^\/api\/whatsapp$/, () => waView()],
    ['POST', /^\/api\/whatsapp\/connect$/, () => ((s.whatsapp.state = 'qr'), waView())],
    ['POST', /^\/api\/demo\/scan$/, () => ((s.whatsapp.state = s.whatsapp.state === 'qr' ? 'connecte' : s.whatsapp.state), waView())],
    ['POST', /^\/api\/whatsapp\/disconnect$/, () => ((s.whatsapp.state = 'arrete'), waView())],
    [
      'GET',
      /^\/api\/admin\/organizations$/,
      () => [
        {
          id: ORG_ID,
          name: s.org.name,
          ownerEmail: session.user.email,
          createdAt: s.org.createdAt.toISOString(),
          whatsapp: { state: s.whatsapp.state, phone: waView().phone, driver: s.whatsapp.driver, error: null },
        },
      ],
    ],
    [
      'PUT',
      /^\/api\/admin\/organizations\/([^/]+)\/whatsapp-driver$/,
      (_, b) => {
        const driver = b.driver === 'wwebjs' ? 'wwebjs' : 'baileys';
        if (driver !== s.whatsapp.driver && s.whatsapp.state !== 'arrete') s.whatsapp.state = 'qr';
        s.whatsapp.driver = driver;
        return waView();
      },
    ],
    [
      'POST',
      /^\/api\/demo\/client-message$/,
      (_, b) => clientWrites(String(b.phone ?? ''), String(b.body ?? ''), b.name ? String(b.name) : undefined),
    ],
  ];

  return {
    /** Même contrat que l'API : rend le JSON de la réponse, ou lève une DemoError avec le message à afficher. */
    async handle(method: string, url: string, body?: unknown): Promise<unknown> {
      tick();
      const path = url.split('?')[0]!;
      if (body instanceof FormData) {
        const file = body.get('file');
        if (method === 'POST' && path === '/api/knowledge/files' && file instanceof File) {
          // Même lecture que sur le serveur : un PDF scanné ou abîmé est refusé avec un message clair.
          let text: string;
          try {
            text = await extractText(new Uint8Array(await file.arrayBuffer()), file.type, file.name);
          } catch (e) {
            throw new DemoError(400, e instanceof Error ? e.message : 'Fichier illisible');
          }
          s.knowledge.unshift({
            id: uid(),
            kind: 'fichier',
            title: file.name.replace(/\.[^.]+$/, ''),
            text,
            filename: file.name,
            sizeBytes: file.size,
            createdAt: now(),
          });
          return knowledgeView()[0];
        }
      }
      for (const [m, re, fn] of routes) {
        const match = m === method ? path.match(re) : null;
        if (match) return json(fn(match, (body ?? {}) as Body) ?? null);
      }
      throw new DemoError(404, 'Introuvable dans l’aperçu');
    },
  };
}

export type DemoBackend = ReturnType<typeof createDemoBackend>;

/** Image de QR de l'aperçu : elle ne relie aucun numéro. */
const QR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><rect width="29" height="29" fill="#fff"/><path fill="#000" d="${(() => {
      let d = '';
      const finder = (x: number, y: number) => (d += `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`);
      finder(1, 1);
      finder(21, 1);
      finder(1, 21);
      let seed = 7;
      for (let y = 1; y < 28; y++)
        for (let x = 1; x < 28; x++) {
          const inFinder = (x < 9 && y < 9) || (x > 19 && y < 9) || (x < 9 && y > 19);
          seed = (seed * 9301 + 49297) % 233280;
          if (!inFinder && seed / 233280 > 0.55) d += `M${x} ${y}h1v1h-1z`;
        }
      return d;
    })()}" fill-rule="evenodd"/></svg>`,
  );
