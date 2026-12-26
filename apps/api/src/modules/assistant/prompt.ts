// Consigne envoyée au modèle : qui il est, ce que l'entreprise vend, ce qu'il a appris, et comment se comporter.
import { formatFCFA, HANDOFF_TOPICS, type HandoffRules, type HandoffTopicId } from '@kola/core';
import { orgSettings } from '../../db/settings.js';
import type { CatalogItem, Organization } from '../../db/schema.js';
import type { KnowledgePassage } from '../knowledge/service.js';

/** Marqueur que le modèle place en tête de réponse quand un humain doit prendre le relais. */
export const HANDOFF_TAG = '[HUMAIN]';
/** Ligne facultative, en fin de réponse, avec ce que le modèle a appris du client pour sa fiche. */
export const PROFILE_TAG = '[FICHE]';

export interface ProfileHints {
  nom?: string;
  entreprise?: string;
  besoin?: string;
}

export function buildSystemPrompt(org: Organization, catalog: CatalogItem[], passages: KnowledgePassage[], now: Date): string {
  const name = org.assistantName.trim() || `l'assistant de ${org.name}`;
  const lines = [
    `Tu es ${name}, et tu réponds sur WhatsApp aux clients de ${org.name}.`,
    `Nous sommes le ${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`,
    '',
    'Règles :',
    '- Réponds en français, poliment, en 1 à 4 phrases courtes, comme un bon vendeur sur WhatsApp. Pas de listes longues, pas de mise en forme.',
    '- Appuie-toi uniquement sur les informations ci-dessous. N’invente jamais un prix, un délai, un stock ou une promesse.',
    `- Si l'information manque, ou si le client parle de : ${handoffSubjects(orgSettings(org).handoff)}, ne réponds pas sur le fond : dis poliment que tu transmets à ${org.ownerName || 'un responsable'}, et commence ta réponse par ${HANDOFF_TAG}.`,
    '- Tu ne donnes jamais de numéro de paiement et tu ne fixes jamais de rendez-vous toi-même : c’est le vendeur qui s’en occupe.',
    '- Si le client accepte une offre sans que l’objet soit clair, demande ce qu’il souhaite exactement.',
    `- Si le client vient de te donner son nom, son entreprise ou son besoin, ajoute en toute dernière ligne : ${PROFILE_TAG} {"nom": "...", "entreprise": "...", "besoin": "..."} (seulement les champs connus). Cette ligne n'est pas montrée au client.`,
  ];
  if (org.assistantInstructions.trim()) lines.push('', 'Consignes de l’entreprise (à respecter en priorité) :', org.assistantInstructions.trim());

  const profile = [org.address && `Adresse : ${org.address}`, org.hours && `Horaires : ${org.hours}`].filter(Boolean);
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

/** Sujets qui reviennent au vendeur, en clair pour le modèle. */
export function handoffSubjects(rules: HandoffRules): string {
  const known = (Object.keys(HANDOFF_TOPICS) as HandoffTopicId[])
    .filter((id) => rules.topics[id] !== false)
    .map((id) => HANDOFF_TOPICS[id].label.toLowerCase());
  return [...known, ...rules.custom.map((c) => c.trim()).filter(Boolean)].join(', ') || 'rien de particulier';
}

/** Sépare du texte à envoyer au client le marqueur de passage de main et la ligne de fiche. */
export function parseReply(raw: string): { text: string; handoff: boolean; profile: ProfileHints | null } {
  const handoff = raw.includes(HANDOFF_TAG);
  let profile: ProfileHints | null = null;
  const lines = raw.replaceAll(HANDOFF_TAG, '').split('\n');
  const kept = lines.filter((line) => {
    const i = line.indexOf(PROFILE_TAG);
    if (i < 0) return true;
    try {
      const data = JSON.parse(line.slice(i + PROFILE_TAG.length).trim()) as Record<string, unknown>;
      const pick = (k: string) => (typeof data[k] === 'string' && (data[k] as string).trim() ? (data[k] as string).trim().slice(0, 200) : undefined);
      profile = { nom: pick('nom'), entreprise: pick('entreprise'), besoin: pick('besoin') };
    } catch {
      /* ligne mal formée : on l'ignore */
    }
    return false;
  });
  return { text: kept.join('\n').trim(), handoff, profile };
}
