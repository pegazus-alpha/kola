# Avancement — MVP Kola

Dernière mise à jour : 24 déc. 2026.

## Fait
- Cœur : dates FR, montants FCFA, intentions, moteur de réveil (échelle validée par Maxime), seuil auto-calibré, CRM, agent avec passage de main, briefing, liens de paiement, planificateur. 8 tests passent (`npm test`).
- WhatsApp : adaptateurs Baileys et whatsapp-web.js, au choix via `WA_DRIVER` ; les deux bibliothèques s'installent et se chargent. Connexion réelle non testée ici (l'environnement de développement cloud ne peut pas joindre les serveurs WhatsApp ni scanner un QR).
- Serveur HTTP + tableau de bord (testés : API, page de paiement, sauvegarde JSON).
- Démo navigateur en ligne (lien privé) (le cœur tourne dans le navigateur, données fictives).

## À faire ensuite
1. Maxime lance `npm start` sur son PC ou un VPS et scanne le QR (Baileys d'abord).
2. Brancher un vrai modèle d'IA quand la clé sera disponible (`RemoteAI`).
3. Choisir un agrégateur Mobile Money et implémenter `AggregatorPaymentProvider`.
4. Offre payante : adaptateur API officielle WhatsApp Business Cloud, relances automatiques, multi-utilisateur.
5. Pousser sur GitHub une fois que Maxime dit oui et qu'un dépôt est relié.

## Reprendre le travail
- Le dépôt git complet est dans `kola.bundle` : `git clone kola.bundle kola`.
