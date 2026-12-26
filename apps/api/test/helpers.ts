import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDatabase } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { memoryGateway } from '../src/whatsapp/gateway.js';
import type { WhatsAppManager } from '../src/whatsapp/manager.js';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://kola:kola@localhost:5432/kola_test';

/** Application complète sur une base de test vidée, avec une horloge réglable. */
export async function setup(options: { whatsapp?: (db: ReturnType<typeof createDatabase>['db']) => WhatsAppManager } = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB,
    APP_URL: 'https://kola.test',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    ADMIN_EMAILS: 'admin@kola.test',
  });
  const { db, pool } = createDatabase(TEST_DB);
  await runMigrations(db);
  await db.execute(sql`truncate organizations, users restart identity cascade`);
  const clock = { now: new Date(2027, 0, 6, 9, 0) };
  const gateway = memoryGateway();
  const whatsapp = options.whatsapp?.(db);
  const app = await buildApp({ db, config, clock: () => clock.now, gateway: whatsapp ?? gateway }, { whatsapp });
  return {
    app,
    db,
    pool,
    clock,
    gateway,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

/** Corps multipart d'un fichier, pour tester l'import de documents. */
export function filePayload(filename: string, type: string, content: Buffer) {
  const boundary = '----kola-test';
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, content, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

/** Crée un compte et rend le cookie de session à renvoyer. */
export async function signup(app: FastifyInstance, email = 'paul@ndolo.cm') {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/signup',
    payload: { email, password: 'motdepasse-solide', name: 'Paul', organizationName: 'Ndolo Matériaux' },
  });
  const cookie = res.cookies.find((c) => c.name === 'kola_session');
  if (!cookie) throw new Error(`Inscription impossible : ${res.body}`);
  return { cookie: `kola_session=${cookie.value}`, body: res.json() };
}
