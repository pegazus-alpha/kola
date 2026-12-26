import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ItemList } from '@/components/item-list';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { keys, useOrganization } from '@/lib/queries';

/** Les consignes sont gardées une par ligne : l'assistant les reçoit telles quelles. */
const split = (text: string) =>
  text
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

/** Nom de l'assistant, puis ses consignes, ajoutées une à une. */
export function InstructionsSection() {
  const { data: org } = useOrganization();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  useEffect(() => {
    if (org) setName(org.assistantName);
  }, [org]);
  const save = useMutation({
    mutationFn: api.updateAssistantProfile,
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.organization }),
    onError: (e: Error) => toast.error(e.message),
  });
  const rules = split(org?.assistantInstructions ?? '');

  return (
    <section className="space-y-5">
      <div>
        <h2 className="pb-2 text-sm font-medium text-fg-3">Nom de l’assistant</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ assistantName: name.trim() }, { onSuccess: () => toast('Nom enregistré') });
          }}
        >
          <Field label="Nom de l’assistant" className="flex-1 [&>span:first-child]:sr-only">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={org ? `Assistant de ${org.name}` : ''} maxLength={60} />
          </Field>
          {!!org && name.trim() !== org.assistantName && (
            <Button className="h-11" disabled={save.isPending}>
              Enregistrer
            </Button>
          )}
        </form>
      </div>
      <div>
        <h2 className="pb-2 text-sm font-medium text-fg-3">Consignes</h2>
        <ItemList<string>
          items={rules}
          fields={[{ name: 'rule', label: 'Consigne', placeholder: 'Toujours vouvoyer le client', required: true }]}
          toValues={(r) => ({ rule: r })}
          fromValues={(v) => (v.rule ? v.rule.replace(/\n/g, ' ') : 'Écrivez la consigne')}
          render={(r) => ({ title: r })}
          onChange={(next) => save.mutateAsync({ assistantInstructions: next.join('\n') })}
          saving={save.isPending}
          addLabel="Ajouter une consigne"
          empty="Aucune consigne pour l’instant"
        />
      </div>
    </section>
  );
}
