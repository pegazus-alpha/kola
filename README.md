# Kola — copilote commercial greffé sur WhatsApp (MVP)

Kola lit les conversations WhatsApp d'une PME, retient chaque devis et chaque promesse, répond aux questions simples,
passe la main à un humain quand il le faut, et envoie chaque matin au gérant la courte liste des relances du jour.

## Ce que fait le MVP
- **CRM** : contacts créés automatiquement à chaque nouveau numéro, fiche modifiable à la main (visite, appel), étapes, notes, devis, fin de contrat.
- **Moteur de réveil** (`src/core/engine.js`) : chaque contact porte une date de prochaine relance et un niveau de signal. Règles :
  1. promesse datée arrivée à échéance (« je vous rappelle lundi », « je paie le 5 ») ;
  2. le contact a écrit et attend une réponse (ou fin de contrat dans 14 jours) ;
  3. devis raisonnable non daté, selon l'ancienneté (1re relance à J+3, puis tous les 4 jours) ;
  4. « je vais vous revenir » : on patiente 7 jours ;
  5. gros devis non daté : relance discrète, 30 jours minimum ;
  6. disparu après 2 relances sans réponse : on retente après 14 jours.
  Le contenu du message décide ; le fait d'avoir répondu ne sert qu'à départager. Le seuil « gros devis » se calcule seul : 2 × le devis médian de la PME (réglable, ou montant fixe).
- **Agent** (`src/core/ai.js`) : répond aux prix (catalogue), horaires, adresse ; note les promesses ; envoie le lien de paiement quand le client accepte.
  Il **passe la main** (et prévient le gérant sur WhatsApp) quand le client négocie, se plaint, demande quelqu'un ou pose une question qu'il ne comprend pas. Tant qu'un humain a la main, l'agent se tait.
- **Briefing du matin** envoyé sur le WhatsApp du gérant à l'heure choisie (7 h par défaut).
- **Relances** : en un clic avec le message proposé, ou automatiques (option prévue pour l'offre payante).
- **Liens de paiement MTN MoMo / Orange Money** : page `/pay/<réf>` avec montant, numéro marchand et référence ; le gérant confirme la réception, le client reçoit un reçu.

## Ce qui reste simulé ou à brancher
- **IA** : `MockAI`, des règles locales, sans clé ni appel réseau. Un vrai modèle se branche en implémentant `classify()` et `reply()` dans `RemoteAI` (`src/core/ai.js`), avec la clé dans `.env` (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`).
- **Paiement** : pas encore d'agrégateur. `AggregatorPaymentProvider` est le gabarit pour en brancher un (à choisir et vérifier : CinetPay, Notch Pay, Campay…).
- **API officielle WhatsApp Business Cloud** : pas encore d'adaptateur ; c'est le socle prévu de l'offre payante.

## Lancer Kola avec un vrai numéro WhatsApp
Il faut un ordinateur ou un serveur qui reste allumé, avec **Node.js 20 ou plus**.
```bash
npm install               # installe Baileys, whatsapp-web.js et qrcode
cp .env.example .env      # puis choisir WA_DRIVER et définir KOLA_PASSWORD
npm start                 # ouvre http://localhost:3000
```
Au premier démarrage, un QR s'affiche dans le terminal et dans le volet « Connexion » du tableau de bord.
Sur le téléphone de la PME : WhatsApp > ⋮ > Appareils connectés > Connecter un appareil, puis scanner. La session est gardée dans `./auth/`.

### Choisir la bibliothèque WhatsApp (`WA_DRIVER` dans `.env`)
| Valeur | Bibliothèque | Pour | Contre |
|---|---|---|---|
| `baileys` | @whiskeysockets/baileys | léger, pas de navigateur, idéal sur un petit VPS | suit le protocole WhatsApp Web, peut casser après une mise à jour de WhatsApp |
| `wwebjs` | whatsapp-web.js | pilote un vrai WhatsApp Web dans Chromium, très proche de l'usage humain | plus lourd (Chromium, ~300 Mo de RAM) |

Les deux sont non officielles : Meta peut bloquer un numéro qui envoie beaucoup de messages non sollicités. Gardez les relances automatiques désactivées sur ces pilotes.

`npm run` : `start` (serveur), `test` (tests du moteur et du parcours complet), `build:css` (feuille Tailwind CSS `src/web/kola.css`, à relancer après une modification de l'interface), `build:demo` (démo navigateur dans `dist/demo`).
`node scripts/check-whatsapp.mjs` vérifie que Baileys démarre et produit un QR.

## Structure
```
src/core/      cœur sans dépendance (tourne dans Node et dans le navigateur)
  dates.js     dates en français (« lundi », « fin du mois », « le 15 », « dans 2 semaines »…)
  amounts.js   montants FCFA (« 450 000 F », « 450k », « 1,2 million »)
  intent.js    intention d'un message (promesse datée, demande, accord, revenir, négociation, réclamation…)
  engine.js    moteur de réveil, seuil gros devis, messages de relance proposés
  kola.js      CRM, agent, passage de main, paiements, briefing, tick (planificateur)
  ai.js        interface IA (MockAI / RemoteAI)        payments.js  liens MoMo / Orange Money
  view.js      état prêt à afficher                    seed.js      données de démo fictives
src/whatsapp/  adaptateurs Baileys et whatsapp-web.js (même interface)
src/server/    serveur HTTP : API, tableau de bord, page de paiement, briefing planifié
src/web/       application web (mode serveur ou démo locale) : Tailwind CSS aux couleurs Flag, icônes Phosphor, mode clair et sombre, responsive
tests/         node --test
```

## Sécurité
- Définissez `KOLA_PASSWORD` avant d'exposer le tableau de bord sur Internet (authentification HTTP Basic, à placer derrière HTTPS).
- Les données sont dans `data/kola-db.json` et la session WhatsApp dans `auth/` : ne les versionnez pas (déjà dans `.gitignore`).
