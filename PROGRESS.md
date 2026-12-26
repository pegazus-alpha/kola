# Avancement

## Phase 1 — socle

- [x] Monorepo TypeScript (pnpm) : `packages/core`, `apps/api`, `apps/web`
- [x] Moteur de relances porté en TypeScript, 45 tests
- [x] Comptes par entreprise, sessions, isolation des données, 8 tests d'API
- [x] Fiches, conversations, relances du jour, paiements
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

## Corrections du 26 décembre

- [x] Clé d'IA : « Prêt » seulement après vérification auprès du fournisseur ; une clé n'est jamais envoyée à un autre fournisseur ; clé refusée signalée
- [x] PDF et Word lus pour de vrai ; PDF scanné, protégé ou abîmé refusé avec un message clair ; aperçu de ce que Kola a lu
- [x] Paiements : plus de lien, le vendeur note ce qui est attendu ou reçu ; le sujet paiement passe la main au propriétaire
- [x] Passage de main réglable (paiement, rendez-vous, réclamation, prix, demande d'un humain, cas ajoutés) ; sans IA ou en cas d'échec, le client est prévenu et le propriétaire alerté
- [x] Relance « envoyée » seulement si WhatsApp l'a prise ; relances du matin retenues tant que WhatsApp est coupé
- [x] WhatsApp : erreur affichée après plusieurs échecs, nouveau QR après un déliage depuis le téléphone, bandeau toujours visible hors connexion, guide pour le client
- [x] Page Administration : bibliothèque WhatsApp choisie par entreprise
- [x] Mode démonstration dans Réglages, éteint par défaut
- [x] Suppression annulable dans le catalogue et les consignes
