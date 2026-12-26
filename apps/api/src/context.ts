import type { Config } from './config.js';
import type { Database } from './db/client.js';
import type { Clock } from './lib/clock.js';
import type { MessageGateway } from './whatsapp/gateway.js';

/** Dépendances partagées par les modules, injectées une fois au démarrage. */
export interface AppContext {
  db: Database;
  config: Config;
  clock: Clock;
  gateway: MessageGateway;
}
