import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrenchDate, isoDay, addDays } from '../src/core/dates.js';
import { parseAmount } from '../src/core/amounts.js';
import { classifyMessage } from '../src/core/intent.js';
import { computeWake, bigQuoteThreshold } from '../src/core/engine.js';
import { Kola } from '../src/core/kola.js';

const NOW = new Date(2027, 0, 6, 9, 0); // mercredi 6 janvier 2027
const d = (txt) => { const r = parseFrenchDate(txt, NOW); return r && isoDay(r.date); };

test('dates en français', () => {
  assert.equal(d('je vous rappelle demain'), '2027-01-07');
  assert.equal(d('après-demain sans faute'), '2027-01-08');
  assert.equal(d('je passe lundi'), '2027-01-11');
  assert.equal(d('on se voit mercredi'), '2027-01-13'); // même jour → semaine suivante
  assert.equal(d('je paie le 15'), '2027-01-15');
  assert.equal(d('le 15 février'), '2027-02-15');
  assert.equal(d('vers le 20/01'), '2027-01-20');
  assert.equal(d('fin du mois'), '2027-01-31');
  assert.equal(d('dans 3 jours'), '2027-01-09');
  assert.equal(d('dans deux semaines'), '2027-01-20');
  assert.equal(d('début du mois prochain'), '2027-02-02');
  assert.equal(d('je vais vous revenir'), null);
  assert.equal(d('il me faut le 2 pièces'), null);
});

test('montants', () => {
  assert.equal(parseAmount('Le devis est de 450 000 FCFA'), 450000);
  assert.equal(parseAmount('total 2.500.000 F'), 2500000);
  assert.equal(parseAmount('ça fait 450k'), 450000);
  assert.equal(parseAmount('1,2 million'), 1200000);
  assert.equal(parseAmount('je passe le 15'), null);
});

test('intention : le contenu gagne', () => {
  assert.equal(classifyMessage('Je vous rappelle lundi pour confirmer', NOW).intent, 'promesse_datee');
  assert.equal(classifyMessage("Ok je vais vous revenir", NOW).intent, 'revenir');
  assert.equal(classifyMessage('Bonjour, combien coûte le sac de ciment ?', NOW).intent, 'demande');
  assert.equal(classifyMessage('Je veux parler au responsable', NOW).intent, 'humain');
  assert.equal(classifyMessage("C'est trop cher, faites un effort", NOW).intent, 'negociation');
  assert.equal(classifyMessage("C'est bon pour moi, on valide", NOW).intent, 'accord');
  assert.equal(classifyMessage('Non merci, pas intéressé', NOW).intent, 'pas_interesse');
  assert.equal(classifyMessage("J'ai payé ce matin", NOW).intent, 'paiement_fait');
  assert.equal(classifyMessage('Toujours pas livré, je suis déçu', NOW).intent, 'plainte');
});

test('seuil gros devis auto-calibré', () => {
  assert.equal(bigQuoteThreshold([100000, 200000]).source, 'défaut');
  assert.equal(bigQuoteThreshold([100000, 200000, 300000]).value, 400000);
  assert.equal(bigQuoteThreshold([1], { manualThreshold: 5e6 }).value, 5e6);
});

test("échelle de priorité de Maxime", () => {
  const T = { threshold: 1_000_000 };
  const iso = (n) => addDays(NOW, n).toISOString();
  const promise = computeWake({ lastIntent: 'promesse_datee', promiseDate: isoDay(NOW), lastInboundAt: iso(-3), lastOutboundAt: iso(-4) }, NOW, T);
  const wrote = computeWake({ lastIntent: 'demande', lastInboundAt: iso(0), lastOutboundAt: iso(-2) }, NOW, T);
  const quote = computeWake({ quoteAmount: 200000, quoteSentAt: iso(-5), lastOutboundAt: iso(-5), stage: 'devis' }, NOW, T);
  const back = computeWake({ lastIntent: 'revenir', lastInboundAt: iso(-8), lastOutboundAt: iso(-9) }, NOW, T);
  const bigQ = computeWake({ quoteAmount: 4_500_000, quoteSentAt: iso(-31), lastOutboundAt: iso(-31), stage: 'devis' }, NOW, T);
  const gone = computeWake({ lastOutboundAt: iso(-15), lastInboundAt: iso(-30), followUpsWithoutReply: 2, lastIntent: 'demande' }, NOW, T);
  assert.deepEqual([promise, wrote, quote, back, bigQ, gone].map((w) => w.level), [1, 2, 3, 4, 5, 6]);
  assert.ok([promise, wrote, quote, back, bigQ, gone].every((w) => w.due));
  // Gros devis non daté : pas de relance avant 30 jours.
  const bigRecent = computeWake({ quoteAmount: 4_500_000, quoteSentAt: iso(-12), lastOutboundAt: iso(-12), stage: 'devis' }, NOW, T);
  assert.equal(bigRecent.due, false);
  assert.equal(isoDay(bigRecent.wakeDate), isoDay(addDays(NOW, 18)));
  // « Je vais revenir » sur un gros devis : 30 jours minimum aussi.
  const backBig = computeWake({ lastIntent: 'revenir', quoteAmount: 4_500_000, lastInboundAt: iso(-8) }, NOW, T);
  assert.equal(backBig.due, false);
});

test('parcours complet : message entrant, agent, passage de main, paiement', async () => {
  const sent = [];
  const k = new Kola({ whatsapp: { send: async (to, text) => { sent.push({ to, text }); return { ok: true }; } }, clock: () => NOW });
  Object.assign(k.state.business, { name: 'Ndolo Matériaux', ownerName: 'Paul', ownerPhone: '690000000', catalog: [{ name: 'Ciment CPJ 42.5', price: 5200, unit: 'le sac' }] });
  let r = await k.handleInbound({ phone: '677112233', name: 'Kamga', text: 'Bonjour, combien coûte le ciment ?' });
  assert.equal(r.analysis.intent, 'demande');
  assert.match(r.reply.text, /5 200 F/);
  assert.equal(r.contact.phone, '237677112233');
  r = await k.handleInbound({ phone: '677112233', text: 'Je vous reviens lundi pour la commande' });
  assert.equal(r.analysis.intent, 'promesse_datee');
  assert.equal(r.contact.promiseDate, '2027-01-11');
  r = await k.handleInbound({ phone: '677112233', text: 'Je veux parler au patron' });
  assert.equal(r.handoff, true);
  assert.ok(sent.some((s) => s.to === '237690000000'), 'le dirigeant est prévenu sur WhatsApp');
  const before = sent.length;
  r = await k.handleInbound({ phone: '677112233', text: 'Vous êtes là ?' });
  assert.equal(sent.length, before, "l'agent se tait quand un humain a la main");
  k.release(r.contact.id);
  await k.sendMessage(r.contact.id, 'Le devis total est de 520 000 F', { by: 'humain' });
  assert.equal(k.contact(r.contact.id).quoteAmount, 520000);
  r = await k.handleInbound({ phone: '677112233', text: "C'est bon pour moi, on valide" });
  assert.ok(r.payment, 'lien de paiement envoyé après accord');
  assert.match(sent.at(-1).text, /MTN MoMo/);
  await k.confirmPayment(r.payment.id);
  assert.equal(k.contact(r.contact.id).stage, 'client');
  assert.equal(k.stats().encaisse, 520000);
});

test('briefing du matin envoyé une seule fois', async () => {
  const sent = [];
  const k = new Kola({ whatsapp: { send: async (to, text) => { sent.push(text); return { ok: true }; } }, clock: () => NOW });
  k.state.business.ownerPhone = '690000000';
  k.addContact({ name: 'Essomba', phone: '699000001', quoteAmount: 180000 });
  k.contact(k.state.contacts[0].id).quoteSentAt = addDays(NOW, -5).toISOString();
  k.contact(k.state.contacts[0].id).lastOutboundAt = addDays(NOW, -5).toISOString();
  assert.deepEqual(await k.tick(NOW), ['briefing']);
  assert.deepEqual(await k.tick(NOW), []);
  assert.match(sent[0], /1 relance/);
});

test('montant : « 25 m² » n\u2019est pas 25 millions', () => {
  assert.equal(parseAmount('25 m² de carreaux 60x60 : total 237 500 F'), 237500);
});
