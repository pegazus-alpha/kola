import { describe, expect, it } from 'vitest';
import { applyInbound, applyOutbound, type ContactState } from '../src/crm.js';
import { classifyMessage } from '../src/intent.js';

const NOW = new Date(2027, 0, 6, 9, 0);
const base: ContactState = { stage: 'nouveau', lastIntent: 'nouveau', followUpsWithoutReply: 0 };

describe('applyInbound', () => {
  it('enregistre une promesse datée', () => {
    const p = applyInbound(base, classifyMessage('Je vous reviens lundi pour la commande', NOW), NOW, false);
    expect(p.lastIntent).toBe('promesse_datee');
    expect(p.promiseDate).toBe('2027-01-11');
  });
  it('passe en discussion sur une demande', () => {
    expect(applyInbound(base, classifyMessage('C’est combien le ciment ?', NOW), NOW, false).stage).toBe('discussion');
  });
  it('rouvre une conversation reprise en main', () => {
    const c: ContactState = { ...base, handoff: { reason: 'x', at: NOW.toISOString(), by: 'agent', answered: true } };
    expect(applyInbound(c, classifyMessage('Vous êtes là ?', NOW), NOW, false).handoff?.answered).toBe(false);
  });
});

describe('applyOutbound', () => {
  it('fait d’un devis chiffré le devis du contact', () => {
    const p = applyOutbound({ ...base, stage: 'discussion' }, 'Le devis total est de 520 000 F', 'humain', NOW);
    expect(p.quoteAmount).toBe(520_000);
    expect(p.stage).toBe('devis');
  });
  it('compte les relances sans réponse', () => {
    const c: ContactState = { ...base, lastOutboundAt: '2027-01-01T10:00:00Z', lastInboundAt: '2026-12-30T10:00:00Z' };
    expect(applyOutbound(c, 'Bonjour, des nouvelles ?', 'relance', NOW).followUpsWithoutReply).toBe(1);
  });
});
