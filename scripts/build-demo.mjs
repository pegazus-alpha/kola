// Prépare dist/demo : le tableau de bord + le cœur Kola, tel que publié en artefact (démo dans le navigateur).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(ROOT, 'dist', 'demo');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'core'), { recursive: true });
for (const f of ['index.html', 'kola.css', 'app.js', 'backend-local.js', 'backend-http.js']) fs.copyFileSync(path.join(ROOT, 'src/web', f), path.join(out, f));
for (const f of fs.readdirSync(path.join(ROOT, 'src/core'))) fs.copyFileSync(path.join(ROOT, 'src/core', f), path.join(out, 'core', f));
// Balises propres à l'hébergeur de la démo (fichier facultatif hors dépôt, via KOLA_DEMO_META).
const idx = path.join(out, 'index.html');
if (process.env.KOLA_DEMO_META && fs.existsSync(process.env.KOLA_DEMO_META)) fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('</title>\n', '</title>\n' + fs.readFileSync(process.env.KOLA_DEMO_META, 'utf8')));
fs.cpSync(path.join(ROOT, 'src/web/vendor'), path.join(out, 'vendor'), { recursive: true });
console.log('Démo prête dans', out);
