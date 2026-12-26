import { diffDays, formatFCFA, formatPhone, STAGES } from '@kola/core';

export { formatFCFA as money, formatPhone, STAGES };

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export const shortDate = (d: string | Date) => {
  const x = new Date(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]}`;
};
export const time = (d: string | Date) => new Date(d).toTimeString().slice(0, 5);

/** « 10:15 », « hier » ou « 22 déc. », comme dans une messagerie. */
export function listTime(d: string, now = new Date()) {
  const n = diffDays(now, d);
  return n === 0 ? time(d) : n === 1 ? 'hier' : shortDate(d);
}

export function dayLabel(d: string, now = new Date()) {
  const n = diffDays(now, d);
  return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Hier' : shortDate(d);
}

/** Initiales sans la civilité : « Mme Ngo Biyong » → « NB ». */
export function initials(name: string) {
  const words = name
    .replace(/^(M\.|Mme|Mlle|Dr)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  return (
    words
      .map((w) => w[0])
      .join('')
      .slice(0, 2) || '?'
  ).toUpperCase();
}

export const displayName = (c: { name: string; phone: string }) => c.name || formatPhone(c.phone);

/** Montant saisi (« 450 000 », « 450000 F ») → nombre. */
export const parseInput = (v: FormDataEntryValue | null) => Number(String(v ?? '').replace(/\D/g, '')) || null;

/** Montant pour un champ de saisie : 8750000 → « 8 750 000 ». */
export const amountInput = (n: number | null | undefined) => (n == null ? '' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
