// Fournisseurs d'IA proposés dans l'app. Tous exposent une API compatible OpenAI (/chat/completions, /models),
// ce qui permet un seul client, simple à maintenir. « Autre » accepte n'importe quelle adresse compatible.

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  /** Page où l'entreprise crée sa clé. */
  keyUrl: string;
  /** Modèle proposé par défaut, modifiable. */
  suggestedModel: string;
  hasFreeTier: boolean;
}

export const PROVIDERS: ProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
    suggestedModel: 'gemini-2.5-flash',
    hasFreeTier: true,
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    suggestedModel: 'llama-3.3-70b-versatile',
    hasFreeTier: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    suggestedModel: 'openrouter/auto',
    hasFreeTier: true,
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    suggestedModel: 'mistral-small-latest',
    hasFreeTier: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    suggestedModel: 'gpt-4o-mini',
    hasFreeTier: false,
  },
  {
    id: 'custom',
    label: 'Autre (compatible OpenAI)',
    baseUrl: '',
    keyUrl: '',
    suggestedModel: '',
    hasFreeTier: false,
  },
];

export const findProvider = (id: string) => PROVIDERS.find((p) => p.id === id);
