// Dates en français : analyse (« lundi », « fin du mois », « le 15 janvier », « dans 3 jours »…) et utilitaires.
export const DAY_MS = 86_400_000;
export const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'] as const;
export const MONTHS = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
] as const;
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'] as const;
const NUM_WORDS: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  quinze: 15,
  quelques: 3,
};

export type DateInput = Date | string | number;

/** Minuscules, sans accents, apostrophes droites, espaces simples. */
export function normalize(text: unknown): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function startOfDay(d: DateInput): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
export function addDays(d: DateInput, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
/** Nombre de jours calendaires de b à a (positif si a est après b). */
export function diffDays(a: DateInput, b: DateInput): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / DAY_MS);
}
export function isoDay(d: DateInput): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

export function formatDay(d: DateInput | null | undefined, now?: DateInput): string {
  if (d == null) return '';
  const x = new Date(d);
  if (now != null) {
    const n = diffDays(x, now);
    if (n === 0) return "aujourd'hui";
    if (n === 1) return 'demain';
    if (n === -1) return 'hier';
    if (n > 1 && n < 7) return `${WEEKDAYS[x.getDay()]} ${x.getDate()}`;
  }
  return `${x.getDate()} ${MONTHS_FR[x.getMonth()]}`;
}

export function formatAgo(d: DateInput, now: DateInput): string {
  const n = diffDays(now, d);
  if (n <= 0) return "aujourd'hui";
  if (n === 1) return 'hier';
  if (n < 30) return `il y a ${n} jours`;
  const m = Math.round(n / 30);
  return m <= 1 ? 'il y a un mois' : `il y a ${m} mois`;
}

function num(token: string): number | null {
  if (/^\d+$/.test(token)) return parseInt(token, 10);
  return NUM_WORDS[token] ?? null;
}
function nextWeekday(now: Date, wd: number): Date {
  const today = startOfDay(now);
  let delta = (wd - today.getDay() + 7) % 7;
  if (delta === 0) delta = 7;
  return addDays(today, delta);
}

export interface ParsedDate {
  date: Date;
  match: string;
}

/** Cherche une date dans un message en français. La date rendue est à minuit, heure locale. */
export function parseFrenchDate(text: string, now: Date = new Date()): ParsedDate | null {
  const t = ' ' + normalize(text).replace(/[!?.,;:()]/g, ' ') + ' ';
  const today = startOfDay(now);
  const hit = (date: Date, match: string): ParsedDate => ({ date: startOfDay(date), match: match.trim() });
  let m: RegExpMatchArray | null;

  if ((m = t.match(/ (aujourd'hui|aujourd hui|ce soir|cet apres-midi|cet apres midi|tout a l'heure|ce matin) /))) return hit(today, m[1]!);
  if ((m = t.match(/ (apres-demain|apres demain) /))) return hit(addDays(today, 2), m[1]!);
  if ((m = t.match(/ (demain) /))) return hit(addDays(today, 1), m[1]!);

  if ((m = t.match(/ dans (\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|quelques) (jours?|semaines?|mois) /))) {
    const n = num(m[1]!);
    const unit = m[2]!.startsWith('jour') ? 1 : m[2]!.startsWith('semaine') ? 7 : 30;
    if (n) return hit(addDays(today, n * unit), m[0]);
  }
  if ((m = t.match(/ (la semaine prochaine|semaine prochaine) /))) return hit(nextWeekday(today, 1), m[1]!);
  if ((m = t.match(/ (ce week-end|ce weekend|ce week end|en fin de semaine|fin de semaine|fin de la semaine) /))) {
    const sat = (6 - today.getDay() + 7) % 7;
    const fri = Math.max(0, (5 - today.getDay() + 7) % 7);
    return hit(addDays(today, m[1]!.includes('fin') ? fri : sat), m[1]!);
  }
  if ((m = t.match(/ (fin du mois|fin de mois|en fin de mois|a la fin du mois) /))) {
    let d = endOfMonth(today);
    if (diffDays(d, today) < 0) d = endOfMonth(addDays(today, 5));
    return hit(d, m[1]!);
  }
  if ((m = t.match(/ (debut du mois prochain|debut de mois prochain|debut du mois|debut de mois|le mois prochain|mois prochain) /))) {
    return hit(new Date(today.getFullYear(), today.getMonth() + 1, m[1]!.includes('debut') ? 2 : 5), m[1]!);
  }
  const monthAlt = MONTHS.join('|');
  const monthIndex = (name: string) => (MONTHS as readonly string[]).indexOf(name);
  // « le 15 janvier », « 15 janvier 2027 »
  if ((m = t.match(new RegExp(` (?:le )?(\\d{1,2}|1er) (${monthAlt})(?: (\\d{4}))? `)))) {
    const day = m[1] === '1er' ? 1 : parseInt(m[1]!, 10);
    const mon = monthIndex(m[2]!);
    const year = m[3] ? parseInt(m[3], 10) : today.getFullYear();
    let d = new Date(year, mon, day);
    if (!m[3] && diffDays(d, today) < -7) d = new Date(year + 1, mon, day);
    if (day >= 1 && day <= 31) return hit(d, m[0]);
  }
  // « 15/01 » ou « 15/01/2027 »
  if ((m = t.match(/ (\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))? /))) {
    const day = parseInt(m[1]!, 10);
    const mon = parseInt(m[2]!, 10) - 1;
    if (day >= 1 && day <= 31 && mon >= 0 && mon <= 11) {
      const year = m[3] ? parseInt(m[3].length === 2 ? '20' + m[3] : m[3], 10) : today.getFullYear();
      let d = new Date(year, mon, day);
      if (!m[3] && diffDays(d, today) < -7) d = new Date(year + 1, mon, day);
      return hit(d, m[0]);
    }
  }
  // « fin janvier », « début février », « mi-mars », « en janvier »
  if ((m = t.match(new RegExp(` (fin|debut|mi-|mi|en|courant) ?(${monthAlt}) `)))) {
    const mon = monthIndex(m[2]!);
    let year = today.getFullYear();
    if (mon < today.getMonth()) year += 1;
    const kind = m[1]!;
    const day = kind === 'fin' ? new Date(year, mon + 1, 0).getDate() : kind.startsWith('mi') ? 15 : kind === 'debut' ? 2 : 5;
    return hit(new Date(year, mon, day), m[0]);
  }
  // « le 15 » (jour du mois, sans mois)
  if ((m = t.match(/ le (\d{1,2}|1er) (?!\d|h\b|heures?|pieces?|articles?|cartons?|sacs?|f\b|fcfa|francs?|k\b|000)/))) {
    const day = m[1] === '1er' ? 1 : parseInt(m[1]!, 10);
    if (day >= 1 && day <= 31) {
      let d = new Date(today.getFullYear(), today.getMonth(), day);
      if (diffDays(d, today) < 0) d = new Date(today.getFullYear(), today.getMonth() + 1, day);
      return hit(d, m[0]);
    }
  }
  // jour de la semaine : « lundi », « lundi prochain », « d'ici jeudi »
  if ((m = t.match(new RegExp(` (${WEEKDAYS.join('|')})( prochain)? `)))) {
    return hit(nextWeekday(today, (WEEKDAYS as readonly string[]).indexOf(m[1]!)), m[0]);
  }
  return null;
}
