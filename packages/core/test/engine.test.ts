import { describe, expect, it } from 'vitest';
import { addDays, isoDay } from '../src/dates.js';
import { bigQuoteThreshold, compareWake, computeWake, suggestFollowUp, type ContactSnapshot, type Wake } from '../src/engine.js';

const NOW = new Date(2027, 0, 6, 9, 0);
const T = { threshold: 1_000_000 };
const iso = (n: number) => addDays(NOW, n).toISOString();
const wake = (c: Partial<ContactSnapshot>) => computeWake({ stage: 'discussion', ...c }, NOW, T) as Wake;

describe('bigQuoteThreshold', () => {
  it('prend la valeur par défaut avant 3 devis', () => expect(bigQuoteThreshold([100_000, 200_000]).source).toBe('défaut'));
  it('vaut 2 × le devis médian', () => expect(bigQuoteThreshold([100_000, 200_000, 300_000]).value).toBe(400_000));
  it('respecte le seuil manuel', () => expect(bigQuoteThreshold([1], { manualThreshold: 5e6 }).value).toBe(5e6));
});

describe('computeWake : échelle de priorité', () => {
  const promise = wake({ lastIntent: 'promesse_datee', promiseDate: isoDay(NOW), lastInboundAt: iso(-3), lastOutboundAt: iso(-4) });
  const wrote = wake({ lastIntent: 'demande', lastInboundAt: iso(0), lastOutboundAt: iso(-2) });
  const quote = wake({ quoteAmount: 200_000, quoteSentAt: iso(-5), lastOutboundAt: iso(-5), stage: 'devis' });
  const back = wake({ lastIntent: 'revenir', lastInboundAt: iso(-8), lastOutboundAt: iso(-9) });
  const bigQ = wake({ quoteAmount: 4_500_000, quoteSentAt: iso(-31), lastOutboundAt: iso(-31), stage: 'devis' });
  const gone = wake({ lastOutboundAt: iso(-15), lastInboundAt: iso(-30), followUpsWithoutReply: 2, lastIntent: 'demande' });

  it('classe les six niveaux dans l’ordre', () => {
    expect([promise, wrote, quote, back, bigQ, gone].map((w) => w.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect([promise, wrote, quote, back, bigQ, gone].every((w) => w.due)).toBe(true);
  });

  it('attend 30 jours avant de relancer un gros devis', () => {
    const recent = wake({ quoteAmount: 4_500_000, quoteSentAt: iso(-12), lastOutboundAt: iso(-12), stage: 'devis' });
    expect(recent.due).toBe(false);
    expect(isoDay(recent.wakeDate)).toBe(isoDay(addDays(NOW, 18)));
    expect(wake({ lastIntent: 'revenir', quoteAmount: 4_500_000, lastInboundAt: iso(-8) }).due).toBe(false);
  });

  it('ne relance ni un perdu ni un client sans échéance', () => {
    expect(computeWake({ stage: 'perdu', lastInboundAt: iso(-1) }, NOW, T)).toBeNull();
    expect(computeWake({ stage: 'client', lastOutboundAt: iso(-40) }, NOW, T)).toBeNull();
  });

  it('reporte le réveil quand on remet à plus tard', () => {
    const w = wake({ quoteAmount: 200_000, quoteSentAt: iso(-5), lastOutboundAt: iso(-5), stage: 'devis', snoozedUntil: iso(7) });
    expect(w.due).toBe(false);
  });

  it('trie du plus chaud au plus froid', () => {
    expect([gone, quote, promise].sort(compareWake).map((w) => w.level)).toEqual([1, 3, 6]);
  });
});

describe('suggestFollowUp', () => {
  it('cite le montant du devis', () => {
    const c: ContactSnapshot = { name: 'M. Kamga', stage: 'devis', quoteAmount: 200_000, quoteSentAt: iso(-5), lastOutboundAt: iso(-5) };
    expect(suggestFollowUp(c, computeWake(c, NOW, T))).toMatch(/200\u00a0000\u00a0F/);
  });
});
