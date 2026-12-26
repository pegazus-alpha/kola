import { describe, expect, it } from 'vitest';
import { classifyMessage } from '../src/intent.js';

const NOW = new Date(2027, 0, 6, 9, 0);

describe('classifyMessage : le contenu décide', () => {
  it.each([
    ['Je vous rappelle lundi pour confirmer', 'promesse_datee'],
    ['Ok je vais vous revenir', 'revenir'],
    ['Bonjour, combien coûte le sac de ciment ?', 'demande'],
    ['Je veux parler au responsable', 'humain'],
    ["C'est trop cher, faites un effort", 'negociation'],
    ["C'est bon pour moi, on valide", 'accord'],
    ['Non merci, pas intéressé', 'pas_interesse'],
    ["J'ai payé ce matin", 'paiement_fait'],
    ['Toujours pas livré, je suis déçu', 'plainte'],
  ])('« %s » → %s', (text, intent) => expect(classifyMessage(text, NOW).intent).toBe(intent));

  it('lit la date promise', () => {
    expect(classifyMessage('Je vous reviens lundi pour la commande', NOW).date?.getDate()).toBe(11);
  });
});
