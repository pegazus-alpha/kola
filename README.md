# Kola

Assistant commercial sur WhatsApp pour les PME. Kola répond aux clients, tient une fiche par client et rappelle qui relancer, et pourquoi.

## Ce qui tourne aujourd'hui (phase 1)

- Comptes par entreprise : chaque PME a ses données, isolées des autres.
- Conversations, fiches clients et relances du jour, avec le message de relance proposé.
- Moteur de priorités : promesses datées, devis qui vieillissent, gros devis traités avec discrétion, clients qui ne répondent plus.
- Liens de paiement MTN MoMo et Orange Money, avec une page publique pour le client.
- App web installable sur téléphone, en mode clair ou sombre, adaptée au téléphone, à la tablette et à l'ordinateur.

À venir : réglages de l'IA et entraînement (phase 2), connexion WhatsApp par QR (phase 3), assistant du propriétaire et rapport hebdomadaire (phase 4).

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
cp .env.example .env
pnpm db:migrate
pnpm db:seed      # entreprise de démonstration : demo@kola.app / kola-demo-2027
pnpm dev          # API sur :3000, app sur :5173
```

En production : `pnpm build` puis `pnpm start`. Le serveur sert l'API et l'app compilée sur le même port.

## Qualité

```bash
pnpm test        # tests du moteur et de l'API (base kola_test)
pnpm typecheck
pnpm lint
```

## Sécurité

- Mots de passe hachés avec Argon2, sessions par cookie `httpOnly`, seule l'empreinte du jeton est gardée en base.
- Toutes les requêtes métier sont filtrées par l'entreprise de la session.
- Les clés et secrets vont dans `.env`, jamais dans le code.
