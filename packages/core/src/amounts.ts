// Montants en FCFA : « 450 000 F », « 450k », « 1,2 million », « 2.500.000 FCFA ».
import { normalize } from './dates.js';

const CURRENCY = '(?:f\\s?cfa|fcfa|xaf|frs?|francs?|f)\\b';
const AMOUNT_RE = new RegExp(`(\\d{1,3}(?:[ .\\u202f]\\d{3})+|\\d+(?:[.,]\\d+)?)\\s*(millions?|mil+ions?|k\\b|mille)?\\s*(${CURRENCY})?`, 'g');

/** Plus grand montant cité dans le texte, ou null. Un nombre nu (« le 15 ») n'est pas un montant. */
export function parseAmount(text: string): number | null {
  const t = normalize(text);
  const found: number[] = [];
  for (const m of t.matchAll(AMOUNT_RE)) {
    const [, raw = '', mult, cur] = m;
    if (!mult && !cur) continue;
    const grouped = /[ .\u202f]\d{3}/.test(raw) && !raw.includes(',');
    let n = grouped ? parseInt(raw.replace(/[ .\u202f]/g, ''), 10) : parseFloat(raw.replace(',', '.'));
    if (mult) n *= mult.startsWith('m') && mult !== 'mille' ? 1_000_000 : 1000;
    n = Math.round(n);
    if (n >= 500) found.push(n);
  }
  return found.length ? Math.max(...found) : null;
}

/** 450000 → « 450 000 F » (espace insécable). */
export function formatFCFA(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  return (
    Math.round(n)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0F'
  );
}
