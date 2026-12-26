import { HANDOFF_TOPICS, type HandoffTopicId } from '@kola/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ItemList } from '@/components/item-list';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { keys, useOrganization } from '@/lib/queries';

/** Sujets pour lesquels Kola ne répond pas seul : il prévient le client et vous passe la main. */
export function HandoffSection() {
  const { data: org } = useOrganization();
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (handoff: { topics?: Partial<Record<HandoffTopicId, boolean>>; custom: string[] }) =>
      api.updateOrganization({ settings: { handoff: { topics: { ...org!.settings.handoff.topics, ...handoff.topics }, custom: handoff.custom } } }),
    onSuccess: (o) => qc.setQueryData(keys.organization, (old: typeof org) => (old ? { ...old, settings: o.settings } : old)),
    onError: (e: Error) => toast.error(e.message),
  });
  if (!org) return null;
  const rules = org.settings.handoff;
  const owner = org.ownerName || 'vous';

  return (
    <section>
      <h2 className="pb-1 text-sm font-medium text-fg-3">Passer la main à {owner}</h2>
      <p className="pb-2 text-sm text-fg-3">Quand le client en parle, Kola le prévient poliment et vous alerte sur WhatsApp.</p>
      <ul className="mb-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-panel">
        {(Object.keys(HANDOFF_TOPICS) as HandoffTopicId[]).map((id) => (
          <li key={id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4">
              <span className="flex-1 text-[15px]">{HANDOFF_TOPICS[id].label}</span>
              <Switch
                checked={rules.topics[id] !== false}
                onCheckedChange={(v) => save.mutate({ topics: { [id]: v }, custom: rules.custom })}
                aria-label={HANDOFF_TOPICS[id].label}
              />
            </label>
          </li>
        ))}
      </ul>
      <ItemList<string>
        items={rules.custom}
        fields={[{ name: 'topic', label: 'Autre cas', placeholder: 'Commande de plus de 100 sacs', required: true }]}
        toValues={(t) => ({ topic: t })}
        fromValues={(v) => v.topic || 'Décrivez le cas'}
        render={(t) => ({ title: t })}
        onChange={(custom) => save.mutateAsync({ custom })}
        saving={save.isPending}
        addLabel="Ajouter un cas"
        empty="Aucun autre cas"
      />
    </section>
  );
}
