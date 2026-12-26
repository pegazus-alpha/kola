# Avancement

## Phase 1 — socle

- [x] Monorepo TypeScript (pnpm) : `packages/core`, `apps/api`, `apps/web`
- [x] Moteur de relances porté en TypeScript, 45 tests
- [x] Comptes par entreprise, sessions, isolation des données, 8 tests d'API
- [x] Fiches, conversations, relances du jour, paiements MoMo et Orange Money
- [x] Interface React responsive, mode clair et sombre, PWA
- [ ] Logo officiel et ses déclinaisons (icônes de l'app, favicon)

## Phase 2 — assistant (en cours de validation)

- [x] Plusieurs fournisseurs au choix, clé vérifiée en listant les modèles, chiffrée en base
- [x] Connaissances : PDF, Word, texte collé ; découpage en passages et recherche plein texte en français
- [x] Nom de l'assistant et consignes clés
- [x] Discussion de test, passage de main signalé, sources affichées ; 16 tests d'API avec un modèle simulé
- [ ] Essai avec une vraie clé (Maxime)

## Phase 3 — WhatsApp

Connexion de chaque entreprise par QR (Baileys ou whatsapp-web.js), réponses automatiques, passage de main, fiches mises à jour depuis les conversations.

## Phase 4 — assistant du propriétaire

Questions dans l'app ou sur WhatsApp, réponses avec boutons (conversation, fiche, aperçu de relance), rapport hebdomadaire, relances automatiques.
