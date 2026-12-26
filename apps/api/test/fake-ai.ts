import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface FakeAiRequest {
  model: string;
  messages: { role: string; content: string }[];
}

/** Serveur compatible OpenAI pour les tests : rend la réponse voulue et garde les requêtes reçues. */
export async function startFakeAi(answer: (req: FakeAiRequest) => string) {
  const requests: FakeAiRequest[] = [];
  const auth: string[] = [];
  const body = (req: IncomingMessage) =>
    new Promise<string>((ok) => {
      let d = '';
      req.on('data', (c) => (d += c));
      req.on('end', () => ok(d));
    });
  const server = createServer(async (req, res) => {
    auth.push(req.headers.authorization ?? '');
    res.setHeader('content-type', 'application/json');
    if (req.headers.authorization !== 'Bearer bonne-cle') {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: { message: 'invalid key' } }));
    }
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'modele-b' }, { id: 'modele-a' }] }));
    const payload = JSON.parse(await body(req)) as FakeAiRequest;
    requests.push(payload);
    res.end(JSON.stringify({ choices: [{ message: { content: answer(payload) } }] }));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}/v1`, requests, auth, close: () => new Promise((ok) => server.close(ok)) };
}
