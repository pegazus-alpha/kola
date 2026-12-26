// Réglages d'une entreprise, sans dépendance à la base : l'aperçu dans le navigateur les lit aussi.

export interface OrgSettings {
  autoReply: boolean;
  autoFollowUp: boolean;
  briefingHour: number;
  thresholdMultiplier: number;
  manualThreshold: number | null;
  /** Rapport de la semaine envoyé au propriétaire sur WhatsApp, le lundi à briefingHour. */
  weeklyReport: boolean;
  /** Dernier rapport envoyé (ISO). */
  lastReportAt: string | null;
  /** Dernier jour où Kola a envoyé seul les relances (AAAA-MM-JJ). */
  lastAutoFollowUpDay: string | null;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  autoReply: true,
  autoFollowUp: false,
  briefingHour: 7,
  thresholdMultiplier: 2,
  manualThreshold: null,
  weeklyReport: true,
  lastReportAt: null,
  lastAutoFollowUpDay: null,
};

/** Réglages complets d'une entreprise, y compris les clés ajoutées après sa création. */
export function orgSettings(org: { settings: Partial<OrgSettings> }): OrgSettings {
  return { ...DEFAULT_ORG_SETTINGS, ...org.settings };
}
