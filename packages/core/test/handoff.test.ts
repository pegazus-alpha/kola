import { describe, expect, it } from 'vitest';
import { DEFAULT_HANDOFF_RULES, detectHandoffTopic, holdingMessage } from '../src/index.js';

describe('detectHandoffTopic', () => {
  it.each([
    ['Je peux payer par OM ?', 'paiement'],
    ['Vous prenez le mobile money ?', 'paiement'],
    ['J’ai fait le dépôt ce matin', 'paiement'],
    ['Je règle en espèces à la livraison', 'paiement'],
    ['On peut prendre rendez-vous jeudi ?', 'rendez_vous'],
    ['Je peux passer vous voir demain ?', 'rendez_vous'],
    ['C’est trop cher, faites un effort', 'negociation'],
    ['Je veux parler au patron', 'humain'],
    ['Bonjour, vous avez le ciment ?', null],
    ['C’est combien le sac ?', null],
    ['Mon nom est Abena', null],
    ['J’ai reçu la livraison, merci', null],
    ['Vous avez un dépôt à Bonabéri ?', null],
  ])('%s → %s', (text, topic) => expect(detectHandoffTopic(text)).toBe(topic));

  it('respecte les sujets désactivés', () => {
    const rules = { ...DEFAULT_HANDOFF_RULES, topics: { ...DEFAULT_HANDOFF_RULES.topics, paiement: false } };
    expect(detectHandoffTopic('Je paie par OM', rules)).toBeNull();
  });

  it('prévient le client poliment', () => {
    expect(holdingMessage('paiement', 'Paul')).toBe('Merci pour votre message. Je transmets à Paul, qui vous répond très vite pour le paiement.');
  });
});
