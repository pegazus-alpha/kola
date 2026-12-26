import { CaretRight, Cpu } from '@phosphor-icons/react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { useAiSettings, useProviders } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { HandoffSection } from './handoff-section';
import { InstructionsSection } from './instructions-section';
import { KnowledgeSection } from './knowledge-section';
import { ModelDialog } from './model-dialog';
import { TestChat } from './test-chat';

function ModelCard({ onOpen }: { onOpen: () => void }) {
  const { data } = useAiSettings();
  const provider = useProviders().data?.providers.find((p) => p.id === data?.provider);
  return (
    <section>
      <h2 className="pb-2 text-sm font-medium text-fg-3">Modèle</h2>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-16 w-full items-center gap-3 rounded-card border border-line bg-panel px-4 text-left transition-colors hover:bg-fg/[.03]"
      >
        <Cpu size={22} className="text-fg-2" />
        <span className="min-w-0 flex-1">
          <b className="block truncate font-medium">
            {data?.simulated ? 'IA simulée' : data?.keyRejected ? provider?.label : data?.configured ? provider?.label : 'Aucun modèle'}
          </b>
          <span className="block truncate text-sm text-fg-3">
            {data?.simulated
              ? 'Aperçu : aucune clé n’est utilisée ici'
              : data?.keyRejected
                ? 'Le fournisseur a refusé la clé'
                : data?.configured
                  ? data.model
                  : 'Choisissez un fournisseur et collez sa clé'}
          </span>
        </span>
        <Badge tone={data?.configured ? 'gold' : 'muted'}>
          {data?.simulated ? 'Aperçu' : data?.keyRejected ? 'Clé refusée' : data?.configured ? 'Prêt' : 'À régler'}
        </Badge>
        <CaretRight size={16} className="text-fg-3" />
      </button>
    </section>
  );
}

/** Entraîner l'assistant à gauche, le tester à droite. Sur téléphone, deux onglets. */
export function AssistantPage() {
  const { data: settings } = useAiSettings();
  const [tab, setTab] = useState<'apprendre' | 'tester'>('apprendre');
  const [modelOpen, setModelOpen] = useState(false);
  const ready = !!settings?.configured || !!settings?.simulated;

  return (
    <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
      <div className="border-line bg-panel px-4 pt-5 pb-3 lg:hidden">
        <h1 className="pb-3 text-2xl font-semibold tracking-tight">Assistant</h1>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'apprendre', label: 'Apprendre' },
            { value: 'tester', label: 'Tester' },
          ]}
        />
      </div>
      <aside
        className={cn(
          'w-full shrink-0 overflow-y-auto border-line bg-bg lg:block lg:w-[420px] lg:border-r',
          tab === 'apprendre' ? 'block flex-1 lg:flex-none' : 'hidden',
        )}
      >
        <div className="space-y-6 px-4 pt-4 pb-8 lg:px-6 lg:pt-5">
          <h1 className="hidden text-2xl font-semibold tracking-tight lg:block">Assistant</h1>
          <ModelCard onOpen={() => setModelOpen(true)} />
          <KnowledgeSection />
          <InstructionsSection />
          <HandoffSection />
        </div>
      </aside>
      <main className={cn('min-h-0 min-w-0 flex-1 flex-col bg-bg lg:flex', tab === 'tester' ? 'flex' : 'hidden')}>
        <TestChat ready={ready} onConfigure={() => setModelOpen(true)} />
      </main>
      {settings && <ModelDialog key={String(modelOpen)} settings={settings} open={modelOpen} onOpenChange={setModelOpen} />}
    </div>
  );
}
