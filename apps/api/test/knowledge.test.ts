import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { filePayload, setup, signup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
let cookie: string;
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const upload = (name: string, type: string, content: Buffer) => {
  const { payload, headers } = filePayload(name, type, content);
  return t.app.inject({ method: 'POST', url: '/api/knowledge/files', headers: { ...headers, cookie }, payload });
};

beforeAll(async () => {
  t = await setup();
  cookie = (await signup(t.app, 'docs@test.cm')).cookie;
});
afterAll(() => t.close());

describe('lecture des documents', () => {
  it('lit un PDF et montre ce qui a été appris', async () => {
    const res = await upload('tarifs.pdf', 'application/pdf', fixture('tarifs.pdf'));
    expect(res.statusCode).toBe(201);
    const preview = (await t.app.inject({ url: `/api/knowledge/${res.json().id}`, headers: { cookie } })).json();
    expect(preview.excerpt).toContain('Ciment CPJ 42.5 : 5 200 F le sac');
  });

  it('lit un document Word', async () => {
    const res = await upload(
      'conditions.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fixture('conditions.docx'),
    );
    expect(res.statusCode).toBe(201);
    const preview = (await t.app.inject({ url: `/api/knowledge/${res.json().id}`, headers: { cookie } })).json();
    expect(preview.excerpt).toContain('Livraison gratuite à Douala à partir de 100 sacs de ciment.');
  });

  it('refuse un PDF scanné, sans texte, avec un message clair', async () => {
    const res = await upload('scan.pdf', 'application/pdf', fixture('scan.pdf'));
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/ne contient que des images/);
  });

  it('refuse un fichier illisible au lieu d’apprendre du charabia', async () => {
    const garbage = Buffer.from(Array.from({ length: 400 }, (_, i) => '#%&*@!{}[]<>~^|'[i % 15]).join(''));
    const res = await upload('notes.txt', 'text/plain', garbage);
    expect(res.json().message).toMatch(/illisible/);
  });

  it('refuse l’ancien format Word et dit quoi faire', async () => {
    const res = await upload('vieux.doc', 'application/msword', Buffer.from('xxxx'));
    expect(res.json().message).toMatch(/enregistrez-le en \.docx/);
  });

  it('refuse un PDF abîmé', async () => {
    const res = await upload('casse.pdf', 'application/pdf', Buffer.from('%PDF-1.4 pas vraiment un pdf'));
    expect(res.json().message).toMatch(/abîmé ou illisible/);
  });
});
