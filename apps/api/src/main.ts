import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { systemClock } from './lib/clock.js';
import { WhatsAppManager } from './whatsapp/manager.js';

const config = loadConfig();
const { db, pool } = createDatabase(config.DATABASE_URL);
await runMigrations(db);

const whatsapp = new WhatsAppManager({ db, dataDir: config.DATA_DIR, defaultDriver: config.WA_DEFAULT_DRIVER });
const app = await buildApp({ db, config, clock: systemClock, gateway: whatsapp }, { whatsapp });
await app.listen({ port: config.PORT, host: config.HOST });
console.log(`Kola écoute sur le port ${config.PORT}`);
await whatsapp.restore();
const timer = setInterval(() => void app.scheduler.tick(), 5 * 60_000);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    clearInterval(timer);
    await whatsapp.shutdown();
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
