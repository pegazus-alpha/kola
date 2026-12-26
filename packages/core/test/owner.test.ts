import { describe, expect, it } from 'vitest';
import { formatOwnerAnswer, ownerIntent, reportLines, weeklyReport } from '../src/index.js';

describe('ownerIntent', () => {
  it.each([
    ['Qui relancer aujourd’hui ?', 'relances'],
    ['qui je dois rappeler', 'relances'],
    ['Qui attend une réponse ?', 'attente'],
    ['Rapport de la semaine', 'rapport'],
    ['Paiements en attente', 'paiements'],
    ['Mes devis en cours', 'devis'],
    ['Combien de sacs a commandé Kamga ?', 'autre'],
  ])('%s → %s', (q, intent) => expect(ownerIntent(q)).toBe(intent));
});

describe('weeklyReport', () => {
  const to = new Date('2027-01-11T08:00:00');
  const from = new Date('2027-01-04T08:00:00');
  const r = weeklyReport({
    from,
    to,
    contacts: [
      { createdAt: new Date('2027-01-05'), quoteSentAt: new Date('2027-01-06'), quoteAmount: 300_000 },
      { createdAt: new Date('2026-12-01'), quoteSentAt: null, quoteAmount: null },
    ],
    messages: [
      { direction: 'in', author: 'client', sentAt: new Date('2027-01-06') },
      { direction: 'out', author: 'agent', sentAt: new Date('2027-01-06') },
      { direction: 'out', author: 'relance', sentAt: new Date('2027-01-07') },
      { direction: 'in', author: 'client', sentAt: new Date('2026-12-30') },
    ],
    payments: [{ amount: 150_000, status: 'paye', paidAt: new Date('2027-01-08') }],
    handoffs: 1,
    dueToday: 3,
  });
  it('compte la semaine seulement', () => {
    expect(r).toMatchObject({
      newClients: 1,
      received: 1,
      autoReplies: 1,
      quotes: 1,
      quotesAmount: 300_000,
      paid: 1,
      paidAmount: 150_000,
      followUps: 1,
    });
    expect(reportLines(r)[0]).toBe('Du 4 janvier au 11 janvier');
    expect(reportLines(r)).toContain('1 paiement reçu (150\u00a0000\u00a0F)');
  });
});

describe('formatOwnerAnswer', () => {
  it('met un lien par client', () => {
    const text = formatOwnerAnswer(
      {
        intent: 'relances',
        text: '2 relances aujourd’hui',
        report: null,
        items: [{ contactId: 'a1', name: 'Mme Abena', detail: 'Devis de 300 000 F', followUp: true }],
      },
      'https://kola.app/',
    );
    expect(text).toContain('1. Mme Abena : Devis de 300 000 F\nhttps://kola.app/conversations/a1');
  });
});
