import { ArrowSquareOut, CheckCircle } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { api, type AiSettingsView } from '@/lib/api';
import { keys, useProviders } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Choix du fournisseur, de la clé et du modèle. La clé est vérifiée en listant les modèles qu'elle ouvre. */
export function ModelDialog({ settings, open, onOpenChange }: { settings: AiSettingsView; open: boolean; onOpenChange: (o: boolean) => void }) {
  const providers = useProviders().data?.providers ?? [];
  const qc = useQueryClient();
  const [provider, setProvider] = useState(settings.provider ?? 'gemini');
  const [baseUrl, setBaseUrl] = useState(settings.provider === 'custom' ? (settings.baseUrl ?? '') : '');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(settings.model ?? '');
  const [models, setModels] = useState<string[]>([]);
  const preset = providers.find((p) => p.id === provider);
  const keepsKey = !!settings.keyHint && settings.provider === provider && (provider !== 'custom' || settings.baseUrl === baseUrl) && !apiKey;

  const check = useMutation({
    mutationFn: () => api.models({ provider, baseUrl, apiKey: apiKey || undefined }),
    onSuccess: ({ models: list, savedKey }) => {
      setModels(list);
      if (!list.includes(model)) setModel(list.includes(preset?.suggestedModel ?? '') ? preset!.suggestedModel : (list[0] ?? ''));
      const count = `${list.length} ${list.length > 1 ? 'modèles disponibles' : 'modèle disponible'}`;
      toast(savedKey ? `Clé enregistrée vérifiée : ${count}` : `Clé acceptée par ${preset?.label ?? 'le fournisseur'} : ${count}`);
    },
    onError: (e: Error) => {
      setModels([]);
      toast.error(e.message);
    },
  });
  const save = useMutation({
    mutationFn: () => api.saveAiSettings({ provider, baseUrl, model, apiKey: apiKey || undefined }),
    onSuccess: (s) => {
      qc.setQueryData(keys.aiSettings, s);
      toast('Modèle enregistré');
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Modèle d’IA" description="Kola s’en sert pour répondre à vos clients.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div role="radiogroup" aria-label="Fournisseur" className="grid grid-cols-2 gap-2">
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={provider === p.id}
              onClick={() => {
                setProvider(p.id);
                setModels([]);
                setModel(p.id === settings.provider ? (settings.model ?? p.suggestedModel) : p.suggestedModel);
              }}
              className={cn(
                'flex min-h-14 flex-col items-start justify-center rounded-control border px-3 py-2 text-left text-sm transition-colors',
                provider === p.id ? 'border-flag-gold bg-accent-soft' : 'border-line hover:bg-fg/[.03]',
              )}
            >
              <span className="font-medium">{p.label}</span>
              {p.hasFreeTier && <span className="text-xs text-fg-3">Offre gratuite</span>}
            </button>
          ))}
        </div>

        {provider === 'custom' && (
          <Field label="Adresse de l’API" hint="Elle finit souvent par /v1">
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…/v1" required />
          </Field>
        )}

        <Field
          label="Clé d’API"
          hint={
            keepsKey
              ? settings.keyRejected
                ? `La clé enregistrée (${settings.keyHint}) a été refusée par le fournisseur. Collez-en une nouvelle.`
                : `Clé enregistrée : ${settings.keyHint}. Laissez vide pour la garder.`
              : 'Kola la vérifie auprès du fournisseur avant de l’enregistrer.'
          }
        >
          <Input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
            placeholder={keepsKey ? '••••••••' : 'Collez votre clé'}
          />
        </Field>
        {preset?.keyUrl && (
          <a href={preset.keyUrl} target="_blank" rel="noreferrer" className="-mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent">
            Obtenir une clé {preset.label}
            <ArrowSquareOut size={14} />
          </a>
        )}

        <div className="flex items-end gap-2">
          <Field label="Modèle" className="flex-1">
            {models.length ? (
              <Select value={model} onChange={(e) => setModel(e.target.value)}>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            ) : (
              <Input value={model} onChange={(e) => setModel(e.target.value)} required />
            )}
          </Field>
          <Button type="button" variant="soft" onClick={() => check.mutate()} disabled={check.isPending || (!apiKey && !keepsKey)}>
            {models.length ? <CheckCircle weight="fill" className="text-accent" /> : null}
            Vérifier
          </Button>
        </div>

        <Button size="lg" className="w-full" disabled={save.isPending || !model || (!apiKey && !keepsKey)}>
          {save.isPending ? 'Vérification…' : 'Vérifier et enregistrer'}
        </Button>
      </form>
    </Dialog>
  );
}
