import { FileDoc, FilePdf, FileText, Plus, TextAa, Trash, UploadSimple } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/empty';
import { Field, Input, Textarea } from '@/components/ui/input';
import { api, type KnowledgeSourceView } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { keys, useKnowledge, useProviders } from '@/lib/queries';

function SourceIcon({ s }: { s: KnowledgeSourceView }) {
  const name = s.filename?.toLowerCase() ?? '';
  const Icon = s.kind === 'texte' ? TextAa : name.endsWith('.pdf') ? FilePdf : name.endsWith('.docx') ? FileDoc : FileText;
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-control bg-fg/[.05] text-fg-2">
      <Icon size={20} />
    </span>
  );
}

const size = (chars: number) => (chars < 1000 ? `${chars} caractères` : `${Math.round(chars / 1000)} k caractères`);

function PasteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: api.addKnowledgeText,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.knowledge });
      toast('Texte appris');
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Coller un texte"
      description="Prix, services, conditions, questions fréquentes : tout ce qu’un vendeur doit savoir."
      className="md:max-w-2xl"
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          add.mutate({ title: String(f.get('title')), text: String(f.get('text')) });
        }}
      >
        <Field label="Titre">
          <Input name="title" placeholder="Ex. Conditions de livraison" required />
        </Field>
        <Field label="Texte">
          <Textarea name="text" rows={12} required className="leading-6" />
        </Field>
        <Button size="lg" className="w-full" disabled={add.isPending}>
          Apprendre ce texte
        </Button>
      </form>
    </Dialog>
  );
}

/** Ce que Kola a vraiment lu dans une source : on vérifie d'un coup d'œil qu'un PDF ou un Word a été bien compris. */
function SourceDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['knowledge', id], queryFn: () => api.knowledgeSource(id!), enabled: !!id });
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()} title={data?.title ?? 'Source'} description="Le début du texte que Kola a appris.">
      {data ? (
        <p className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-control bg-fg/[.04] p-3 text-sm leading-6">{data.excerpt}</p>
      ) : (
        <Skeleton className="h-40" />
      )}
    </Dialog>
  );
}

export function KnowledgeSection() {
  const { data, isPending } = useKnowledge();
  const accepted = useProviders().data?.acceptedFiles ?? '.pdf,.docx,.txt';
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files)
        await api.addKnowledgeFile(f).catch((e: Error) => {
          throw new Error(files.length > 1 ? `${f.name} : ${e.message}` : e.message);
        });
    },
    onSuccess: (_d, files) => toast(files.length > 1 ? `${files.length} fichiers appris` : 'Fichier appris'),
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.knowledge }),
  });
  const remove = useMutation({
    mutationFn: api.removeKnowledge,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.knowledge });
      toast('Source retirée');
    },
  });

  return (
    <section>
      <div className="flex items-center gap-2 pb-2">
        <h2 className="flex-1 text-sm font-medium text-fg-3">Connaissances</h2>
      </div>
      <div className="overflow-hidden rounded-card border border-line bg-panel">
        <div className="grid grid-cols-2 gap-2 p-2">
          <Button variant="soft" onClick={() => input.current?.click()} disabled={upload.isPending}>
            <UploadSimple />
            {upload.isPending ? 'Lecture…' : 'Fichier'}
          </Button>
          <Button variant="soft" onClick={() => setPasting(true)}>
            <Plus />
            Texte
          </Button>
          <input
            ref={input}
            type="file"
            accept={accepted}
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) upload.mutate(files);
            }}
          />
        </div>
        {isPending && <Skeleton className="m-3 h-10" />}
        {data?.length === 0 && (
          <p className="border-t border-line px-4 py-5 text-sm text-fg-2">
            Ajoutez votre catalogue, vos tarifs ou vos conditions de vente en PDF, Word ou texte. Kola s’en sert pour répondre.
          </p>
        )}
        <ul className="divide-y divide-line border-t border-line empty:hidden">
          {data?.map((s) => (
            <li key={s.id} className="flex items-center gap-1 pl-3">
              <button
                type="button"
                onClick={() => setViewing(s.id)}
                className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
                aria-label={`Voir ce que Kola a lu dans ${s.title}`}
              >
                <SourceIcon s={s} />
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-[15px] font-medium">{s.title}</b>
                  <span className="text-xs text-fg-3">
                    {size(s.chars)} · {shortDate(s.createdAt)}
                  </span>
                </div>
              </button>
              <Button variant="ghost" size="icon-sm" className="mr-1.5" aria-label={`Retirer ${s.title}`} onClick={() => remove.mutate(s.id)}>
                <Trash />
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <PasteDialog open={pasting} onOpenChange={setPasting} />
      <SourceDialog id={viewing} onClose={() => setViewing(null)} />
    </section>
  );
}
