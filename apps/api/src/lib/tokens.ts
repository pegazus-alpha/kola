import { createHash, randomBytes } from 'node:crypto';

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
/** Référence courte et lisible pour un paiement, par exemple « KOLA-7Q4M2X ». */
export const paymentRef = () => 'KOLA-' + randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
