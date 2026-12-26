# Kola

Assistant commercial sur WhatsApp pour les PME. Kola répond aux clients, tient une fiche par client et rappelle qui relancer, et pourquoi.

## Ce qui tourne aujourd'hui (phases 1 à 4)

- Comptes par entreprise : chaque PME a ses données, isolées des autres.
- Conversations, fiches clients et relances du jour, avec le message de relance proposé.
- Moteur de priorités : promesses datées, devis qui vieillissent, grosses commandes traitées avec discrétion, clients qui ne répondent plus.
- Paiements notés par le vendeur (Orange Money, MTN MoMo, virement, espèces, chèque) : Kola n'envoie aucun lien et ne donne aucun numéro de paiement.
- Passage de main : quand un client parle de paiement, de rendez-vous, de réclamation, de prix ou demande quelqu'un (ou d'un cas ajouté par l'entreprise), Kola le prévient poliment et alerte le propriétaire. Pareil si aucune IA n'est prête ou si elle échoue.
- Assistant à entraîner : choix du fournisseur d'IA (Gemini, Groq, OpenRouter, Mistral, OpenAI ou toute API compatible OpenAI), clé collée dans l'app et chiffrée en base, documents PDF, Word et texte, consignes clés, discussion de test qui montre d'où vient chaque réponse.
- WhatsApp : chaque entreprise relie son numéro en scannant un QR. L'administrateur de Kola choisit Baileys (sans navigateur) ou whatsapp-web.js pour chaque entreprise, sur la page Administration (comptes listés dans ADMIN_EMAILS). Kola répond seul aux clients, met leur fiche à jour, passe la main au vendeur quand il le faut et prévient le propriétaire sur WhatsApp.
- Assistant du propriétaire, dans l'app (écran Demander) ou sur WhatsApp : qui relancer aujourd'hui, qui attend une réponse, paiements et devis en cours, rapport de la semaine. Chaque client cité s'ouvre en un clic.
- Mode démonstration dans Réglages, éteint par défaut : on écrit comme un client et on voit Kola répondre, sans rien envoyer sur WhatsApp.
- Rapport de la semaine le lundi et relances automatiques le matin, si l'entreprise les active.
- App web installable sur téléphone, en mode clair ou sombre, adaptée au téléphone, à la tablette et à l'ordinateur.

## Structure

```
packages/core   logique métier sans dépendance : dates et montants en français, intentions, moteur de relances, mise à jour des fiches
apps/api        serveur Fastify + PostgreSQL (Drizzle) : comptes, sessions, fiches, messages, paiements
apps/web        app React (Vite, Tailwind CSS, Radix, icônes Phosphor), installable (PWA)
```

## Démarrer

Prérequis : Node 22, pnpm 10, PostgreSQL 16 (ou `docker compose up -d`).

```bash
pnpm install
cp .env.example .env   # puis renseignez ENCRYPTION_KEY : openssl rand -base64 32
pnpm db:migrate
pnpm db:seed      # entreprise de démonstration : demo@kola.app / kola-demo-2027
pnpm dev          # API sur :3000, app sur :5173
```

Aperçu sans serveur : `pnpm --filter @kola/web build:demo` produit `apps/web/dist-demo`, une version statique de l'app où l'API tourne en mémoire dans le navigateur (WhatsApp et IA simulés, signalés à l'écran).

En production : `pnpm build` puis `pnpm start`. Le serveur sert l'API et l'app compilée sur le même port.

Réglez `TZ=Africa/Douala` (ou le fuseau des entreprises) : le rapport du lundi et les relances du matin suivent l'heure du serveur.

Les sessions WhatsApp sont gardées dans `DATA_DIR` (par défaut `./data`) : ce dossier doit survivre aux redémarrages. Pour whatsapp-web.js, installez Chromium sur le serveur et indiquez son chemin dans `CHROME_PATH`.

## Qualité

```bash
pnpm test        # tests du moteur et de l'API (base kola_test)
pnpm typecheck
pnpm lint
```

## Sécurité

- Clés d'API des entreprises chiffrées en AES-256-GCM, jamais renvoyées à l'app (seuls les derniers caractères s'affichent).
- Mots de passe hachés avec Argon2, sessions par cookie `httpOnly`, seule l'empreinte du jeton est gardée en base.
- Toutes les requêtes métier sont filtrées par l'entreprise de la session.
- Les clés et secrets vont dans `.env`, jamais dans le code.
