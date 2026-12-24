// Kola — montants en FCFA : "450 000 F", "450k", "1,2 million", "2.500.000 FCFA".
import { normalize } from './dates.js';

const CURRENCY = '(?:f\\s?cfa|fcfa|xaf|frs?|francs?|f)\\b';

export function parseAmount(text) {
  const t = normalize(text);
  const found = [];
  const re = new RegExp(`(\\d{1,3}(?:[ .\\u202f]\\d{3})+|\\d+(?:[.,]\\d+)?)\\s*(millions?|mil+ions?|m\\b|k\\b|mille)?\\s*(${CURRENCY})?`, 'g');
  let m;
  while ((m = re.exec(t))) {
    const raw = m[1], mult = m[2], cur = m[3];
    if (!mult && !cur) continue; // un nombre nu n'est pas un montant ("le 15")
    let n = /[ .\u202f]\d{3}/.test(raw) && !/[,]/.test(raw) ? parseInt(raw.replace(/[ .\u202f]/g, ''), 10) : parseFloat(raw.replace(',', '.'));
    if (mult) n *= /^m/.test(mult) ? 1_000_000 : 1000;
    n = Math.round(n);
    if (n >= 500) found.push(n);
  }
  return found.length ? Math.max(...found) : null;
}

export function formatFCFA(n) {
  if (n == null || isNaN(n)) return '—';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
}
export function formatShort(n) {
  if (n == null) return '—';
  if (n >= 1_000_000) return (Math.round(n / 100_000) / 10).toString().replace('.', ',') + ' M F';
  if (n >= 10_000) return Math.round(n / 1000) + ' k F';
  return formatFCFA(n);
}
