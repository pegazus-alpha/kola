import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { systemClock } from './lib/clock.js';
import { disconnectedGateway } from './whatsapp/gateway.js';

const config = loadConfig();
const { db, pool } = createDatabase(config.DATABASE_URL);
await runMigrations(db);

const app = await buildApp({ db, config, clock: systemClock, gateway: disconnectedGateway });
await app.listen({ port: config.PORT, host: config.HOST });
console.log(`Kola écoute sur le port ${config.PORT}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
