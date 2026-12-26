# Avancement

## Phase 1 — socle

- [x] Monorepo TypeScript (pnpm) : `packages/core`, `apps/api`, `apps/web`
- [x] Moteur de relances porté en TypeScript, 45 tests
- [x] Comptes par entreprise, sessions, isolation des données, 8 tests d'API
- [x] Fiches, conversations, relances du jour, paiements MoMo et Orange Money
- [x] Interface React responsive, mode clair et sombre, PWA
- [ ] Logo officiel et ses déclinaisons (icônes de l'app, favicon)

## Phase 2 — assistant

- [x] Plusieurs fournisseurs au choix, clé vérifiée en listant les modèles, chiffrée en base
- [x] Connaissances : PDF, Word, texte collé ; découpage en passages et recherche plein texte en français
- [x] Nom de l'assistant et consignes clés
- [x] Discussion de test, passage de main signalé, sources affichées ; 16 tests d'API avec un modèle simulé
- [ ] Essai avec une vraie clé (Maxime)

## Phase 3 — WhatsApp

- [x] Connexion de chaque entreprise par QR, Baileys ou whatsapp-web.js au choix ; session gardée sur le serveur et rouverte au démarrage
- [x] Réponses automatiques avec l'assistant entraîné, sur l'historique de la conversation
- [x] Passage de main au vendeur, alerte WhatsApp au propriétaire, l'assistant se tait ensuite
- [x] Fiche complétée par ce que le client dit de lui (nom, entreprise, besoin), sans écraser la saisie du vendeur
- [x] Écran de connexion dans Réglages et bandeau dans Conversations ; 6 tests d'API avec un pilote WhatsApp simulé
- [ ] Essai avec un vrai numéro (Maxime)

## Phase 4 — assistant du propriétaire

- [x] Écran Demander : « qui relancer aujourd'hui ? », « qui attend une réponse ? », paiements, devis, rapport ; chaque client cité a ses boutons Conversation, Fiche et Relance
- [x] Les mêmes questions sur WhatsApp, depuis le numéro du propriétaire, avec un lien par client
- [x] Questions libres confiées au modèle d'IA de l'entreprise, à partir des fiches
- [x] Rapport de la semaine envoyé le lundi sur WhatsApp
- [x] Relances automatiques chaque matin à 9 h (sauf gros devis et clients suivis par un humain), puis un récapitulatif au propriétaire
- [x] Catalogue et consignes saisis un élément à la fois
- [x] 28 tests d'API, 54 tests du moteur
