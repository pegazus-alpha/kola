import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { api } from '@/lib/api';
import { keys, useOrganization } from '@/lib/queries';

/** Nom de l'assistant et consignes clés, enregistrés quand on clique sur Enregistrer. */
export function InstructionsSection() {
  const { data: org } = useOrganization();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [rules, setRules] = useState('');
  useEffect(() => {
    if (org) {
      setName(org.assistantName);
      setRules(org.assistantInstructions);
    }
  }, [org]);
  const dirty = !!org && (name !== org.assistantName || rules !== org.assistantInstructions);
  const save = useMutation({
    mutationFn: () => api.updateAssistantProfile({ assistantName: name, assistantInstructions: rules }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.organization });
      toast('Consignes enregistrées');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section>
      <h2 className="pb-2 text-sm font-medium text-fg-3">Consignes</h2>
      <form
        className="space-y-3 rounded-card border border-line bg-panel p-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label="Nom de l’assistant" hint="Le nom sous lequel il se présente aux clients">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={org ? `Assistant de ${org.name}` : ''} maxLength={60} />
        </Field>
        <Field label="Consignes clés">
          <Textarea
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            rows={5}
            className="leading-6"
            placeholder={'Ex. Toujours vouvoyer.\nNe jamais promettre de livraison le dimanche.\nProposer le paiement MoMo après un accord.'}
          />
        </Field>
        {dirty && (
          <Button className="w-full" disabled={save.isPending}>
            Enregistrer
          </Button>
        )}
      </form>
    </section>
  );
}
