import { describe, expect, it } from 'vitest';
import { isoDay, parseFrenchDate } from '../src/dates.js';

const NOW = new Date(2027, 0, 6, 9, 0); // mercredi 6 janvier 2027
const d = (txt: string) => {
  const r = parseFrenchDate(txt, NOW);
  return r && isoDay(r.date);
};

describe('parseFrenchDate', () => {
  it.each([
    ['je vous rappelle demain', '2027-01-07'],
    ['après-demain sans faute', '2027-01-08'],
    ['je passe lundi', '2027-01-11'],
    ['on se voit mercredi', '2027-01-13'],
    ['je paie le 15', '2027-01-15'],
    ['le 15 février', '2027-02-15'],
    ['vers le 20/01', '2027-01-20'],
    ['fin du mois', '2027-01-31'],
    ['dans 3 jours', '2027-01-09'],
    ['dans deux semaines', '2027-01-20'],
    ['début du mois prochain', '2027-02-02'],
  ])('« %s » → %s', (text, expected) => expect(d(text)).toBe(expected));

  it.each(['je vais vous revenir', 'il me faut le 2 pièces'])('« %s » ne contient pas de date', (text) => expect(d(text)).toBeNull());
});
