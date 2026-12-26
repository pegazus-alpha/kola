import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Chiffrement AES-256-GCM : « iv.tag.données », chaque partie en base64url. */
export function encrypt(plain: string, keyBase64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyBase64, 'base64'), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(payload: string, keyBase64: string): string {
  const [iv, tag, data] = payload.split('.').map((p) => Buffer.from(p, 'base64url'));
  if (!iv || !tag || !data) throw new Error('Donnée chiffrée illisible');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyBase64, 'base64'), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/** « sk-abc…wxyz » : assez pour reconnaître une clé, jamais assez pour l'utiliser. */
export const maskKey = (key: string) => (key.length <= 8 ? '••••' : `${key.slice(0, 3)}••••${key.slice(-4)}`);
