// Numéros WhatsApp au format international sans « + » (Cameroun par défaut).

/** « 6 99 44 55 66 », « +237699445566 » → « 237699445566 ». Rend null si le numéro est inexploitable. */
export function normalizePhone(input: string, defaultCountry = '237'): string | null {
  const digits = String(input ?? '')
    .replace(/\D/g, '')
    .replace(/^00/, '');
  if (!digits) return null;
  if (digits.length === 9 && digits.startsWith('6')) return defaultCountry + digits;
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

/** « 237699445566 » → « +237 6 99 44 55 66 » pour l'affichage. */
export function formatPhone(phone: string): string {
  const m = /^237(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+237 ${m.slice(1).join(' ')}` : `+${phone}`;
}
