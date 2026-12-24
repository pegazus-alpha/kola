// Kola — état « prêt à afficher » pour le tableau de bord (utilisé par le serveur et la démo).
import { STAGES } from './kola.js';

export function viewState(kola, extra = {}) {
  const now = kola.now();
  const b = kola.briefing(now);
  const board = kola.board(now);
  const byId = Object.fromEntries(board.map((r) => [r.contact.id, r.wake]));
  const lastMsg = {};
  for (const m of kola.state.messages) lastMsg[m.contactId] = m;
  return {
    now: now.toISOString(),
    business: kola.state.business,
    settings: kola.state.settings,
    threshold: kola.threshold(),
    stats: kola.stats(),
    stages: STAGES,
    briefing: {
      text: b.text, moneyAtStake: b.moneyAtStake,
      due: b.due.map((r) => ({ id: r.contact.id, suggestion: r.suggestion })),
      handoffs: b.handoffs.map((r) => r.contact.id),
      upcoming: b.upcoming.slice(0, 8).map((r) => r.contact.id),
    },
    contacts: kola.state.contacts.map((c) => ({ ...c, wake: byId[c.id] || null, last: lastMsg[c.id] || null })),
    payments: [...kola.state.payments].reverse(),
    log: kola.state.log.slice(0, 40),
    ai: kola.ai?.name || '',
    ...extra,
  };
}
