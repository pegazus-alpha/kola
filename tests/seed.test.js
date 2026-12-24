import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kola } from '../src/core/kola.js';
import { seedDemo } from '../src/core/seed.js';
import { viewState } from '../src/core/view.js';

test('démo : le briefing suit l\u2019échelle de priorité', async () => {
  const now = new Date(2027, 0, 6, 8, 0); // mercredi
  const k = new Kola({ clock: () => now });
  await seedDemo(k);
  const v = viewState(k);
  const name = (id) => v.contacts.find((c) => c.id === id).name;
  const order = v.briefing.due.map((d) => name(d.id));
  console.log(order, v.contacts.map((c) => [c.name, c.wake?.level, c.wake?.reason, c.wake?.due]));
  assert.ok(order.indexOf('M. Kamga') >= 0 && order.indexOf('M. Kamga') < order.indexOf('Mme Essomba'));
  assert.ok(!order.includes('M. Fotso'), 'gros devis récent : pas de relance avant 30 jours');
  assert.ok(order.indexOf('M. Tchoumi') > order.indexOf('Mme Essomba'));
  assert.ok(order.indexOf('Mme Ateba') === order.length - 1);
});
