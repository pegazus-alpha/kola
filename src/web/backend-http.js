// Tableau de bord ↔ serveur Kola (mode réel : WhatsApp connecté).
async function call(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
  return data;
}
export function createHttpBackend() {
  const c = (id, a) => `/api/contacts/${encodeURIComponent(id)}/${a}`;
  return {
    mode: 'server',
    state: () => call('GET', '/api/state'),
    messages: (id) => call('GET', c(id, 'messages')),
    addContact: (b) => call('POST', '/api/contacts', b),
    updateContact: (id, b) => call('PATCH', `/api/contacts/${encodeURIComponent(id)}`, b),
    send: (id, text) => call('POST', c(id, 'send'), { text }),
    followUp: (id, text) => call('POST', c(id, 'follow-up'), { text }),
    takeover: (id) => call('POST', c(id, 'takeover')),
    release: (id) => call('POST', c(id, 'release')),
    snooze: (id, days) => call('POST', c(id, 'snooze'), { days }),
    lost: (id) => call('POST', c(id, 'lost')),
    paymentLink: (id, b) => call('POST', c(id, 'payment-link'), b),
    confirmPayment: (id) => call('POST', `/api/payments/${encodeURIComponent(id)}/confirm`),
    updateBusiness: (b) => call('PATCH', '/api/business', b),
    updateSettings: (b) => call('PATCH', '/api/settings', b),
    sendBriefing: () => call('POST', '/api/briefing/send'),
    inbound: (b) => call('POST', '/api/test/inbound', b),
  };
}
