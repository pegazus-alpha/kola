import { describe, expect, it } from 'vitest';
import { formatFCFA, parseAmount } from '../src/amounts.js';

describe('parseAmount', () => {
  it.each([
    ['Le devis est de 450 000 FCFA', 450_000],
    ['total 2.500.000 F', 2_500_000],
    ['ça fait 450k', 450_000],
    ['1,2 million', 1_200_000],
    ['5 mille francs', 5_000],
    ['25 m² de carreaux 60x60 : total 237 500 F', 237_500],
  ])('« %s » → %d', (text, expected) => expect(parseAmount(text)).toBe(expected));

  it('ignore un nombre nu', () => expect(parseAmount('je passe le 15')).toBeNull());
});

describe('formatFCFA', () => {
  it('sépare les milliers par une espace insécable', () => expect(formatFCFA(520000)).toBe('520\u00a0000\u00a0F'));
});
