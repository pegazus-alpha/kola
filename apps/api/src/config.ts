import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().url(),
  /** Origine publique de l'app (liens de paiement, cookies). */
  APP_URL: z.string().url().default('http://localhost:5173'),
  /** Durée d'une session, en jours. */
  SESSION_DAYS: z.coerce.number().int().positive().default(30),
  /** Clé de chiffrement des clés d'API (32 octets en base64). Générez-la avec : openssl rand -base64 32 */
  ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'ENCRYPTION_KEY doit faire 32 octets encodés en base64'),
  /** Taille maximale d'un fichier d'entraînement, en mégaoctets. */
  MAX_UPLOAD_MB: z.coerce.number().positive().default(10),
  /** Dossier des données du serveur (sessions WhatsApp). */
  DATA_DIR: z.string().default('./data'),
  /** Comptes administrateurs de la plateforme (emails séparés par des virgules) : ils choisissent la bibliothèque WhatsApp de chaque entreprise. */
  ADMIN_EMAILS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  /** Bibliothèque WhatsApp par défaut des nouvelles entreprises. */
  WA_DEFAULT_DRIVER: z.enum(['baileys', 'wwebjs']).default('baileys'),
  /** Dossier de l'app web compilée, servie par le même serveur en production. */
  WEB_DIST: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${issues}`);
  }
  return parsed.data;
}
