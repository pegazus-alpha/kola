// Consigne envoyée au modèle : qui il est, ce que l'entreprise vend, ce qu'il a appris, et comment se comporter.
import { formatFCFA } from '@kola/core';
import type { CatalogItem, Organization } from '../../db/schema.js';
import type { KnowledgePassage } from '../knowledge/service.js';

/** Marqueur que le modèle place en tête de réponse quand un humain doit prendre le relais. */
export const HANDOFF_TAG = '[HUMAIN]';

export function buildSystemPrompt(org: Organization, catalog: CatalogItem[], passages: KnowledgePassage[], now: Date): string {
  const name = org.assistantName.trim() || `l'assistant de ${org.name}`;
  const lines = [
    `Tu es ${name}, et tu réponds sur WhatsApp aux clients de ${org.name}.`,
    `Nous sommes le ${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`,
    '',
    'Règles :',
    '- Réponds en français, poliment, en 1 à 4 phrases courtes, comme un bon vendeur sur WhatsApp. Pas de listes longues, pas de mise en forme.',
    '- Appuie-toi uniquement sur les informations ci-dessous. N’invente jamais un prix, un délai, un stock ou une promesse.',
    `- Si l'information manque, si le client négocie le prix, se plaint, ou demande à parler à quelqu'un, réponds poliment que tu transmets à ${org.ownerName || 'un responsable'}, et commence ta réponse par ${HANDOFF_TAG}.`,
    '- Si le client accepte une offre sans que l’objet soit clair, demande ce qu’il souhaite exactement.',
  ];
  if (org.assistantInstructions.trim()) lines.push('', 'Consignes de l’entreprise (à respecter en priorité) :', org.assistantInstructions.trim());

  const profile = [
    org.address && `Adresse : ${org.address}`,
    org.hours && `Horaires : ${org.hours}`,
    org.mtnNumber && `Paiement MTN MoMo : ${org.mtnNumber}`,
    org.orangeNumber && `Paiement Orange Money : ${org.orangeNumber}`,
  ].filter(Boolean);
  if (profile.length) lines.push('', 'L’entreprise :', ...profile);
  if (catalog.length) {
    lines.push('', 'Catalogue et prix :', ...catalog.map((i) => `- ${i.name} : ${formatFCFA(i.price)}${i.unit ? ` ${i.unit}` : ''}`));
  }
  if (passages.length) {
    lines.push('', 'Connaissances apprises (extraits des documents de l’entreprise) :');
    for (const p of passages) lines.push(`--- ${p.source}`, p.content);
  }
  return lines.join('\n');
}

/** Sépare le marqueur de passage de main du texte à envoyer au client. */
export function parseReply(raw: string): { text: string; handoff: boolean } {
  const handoff = raw.includes(HANDOFF_TAG);
  return { text: raw.replaceAll(HANDOFF_TAG, '').trim(), handoff };
}
