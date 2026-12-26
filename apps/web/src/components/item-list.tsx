import { PencilSimple, Plus, Trash } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface ItemField {
  name: string;
  label: string;
  placeholder?: string;
  inputMode?: 'text' | 'numeric';
  required?: boolean;
  /** Largeur sur la grille du formulaire : 'full' (par défaut) ou 'half'. */
  width?: 'full' | 'half';
}

interface Props<T> {
  items: T[];
  fields: ItemField[];
  toValues: (item: T) => Record<string, string>;
  /** Rend l'élément saisi, ou un message d'erreur à afficher. */
  fromValues: (values: Record<string, string>) => T | string;
  render: (item: T) => { title: ReactNode; meta?: ReactNode };
  onChange: (items: T[]) => Promise<unknown>;
  addLabel: string;
  empty: string;
  saving?: boolean;
}

/** Liste où l'on ajoute un élément à la fois : « + », on remplit, Enregistrer. Toucher une ligne la modifie. */
export function ItemList<T>({ items, fields, toValues, fromValues, render, onChange, addLabel, empty, saving }: Props<T>) {
  // null : formulaire fermé ; -1 : nouvel élément ; sinon l'index modifié.
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState('');
  const close = () => {
    setEditing(null);
    setError('');
  };

  const form = (index: number) => (
    <form
      key={`form-${index}`}
      className="grid grid-cols-2 gap-3 rounded-card border border-flag-gold/60 bg-panel p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()]));
        const item = fromValues(values);
        if (typeof item === 'string') return setError(item);
        const next = index < 0 ? [...items, item] : items.map((x, i) => (i === index ? item : x));
        void onChange(next).then(close);
      }}
    >
      {fields.map((f, i) => (
        <Field key={f.name} label={f.label} className={f.width === 'half' ? 'col-span-1' : 'col-span-2'}>
          <Input
            name={f.name}
            defaultValue={index >= 0 ? toValues(items[index]!)[f.name] : ''}
            placeholder={f.placeholder}
            inputMode={f.inputMode}
            required={f.required}
            autoFocus={i === 0}
            autoComplete="off"
          />
        </Field>
      ))}
      {error && <p className="col-span-2 text-sm text-red-700 dark:text-red-400">{error}</p>}
      <div className="col-span-2 flex gap-2">
        <Button type="button" variant="soft" className="flex-1" onClick={close}>
          Annuler
        </Button>
        <Button className="flex-1" disabled={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );

  return (
    <div className="space-y-3">
      {items.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-panel">
          {items.map((item, i) =>
            editing === i ? (
              <li key={i} className="p-2">
                {form(i)}
              </li>
            ) : (
              <li key={i} className="flex items-center gap-1 pl-4">
                <button
                  type="button"
                  onClick={() => setEditing(i)}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
                  aria-label="Modifier"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug">{render(item).title}</span>
                    {render(item).meta && <span className="block text-sm text-fg-3">{render(item).meta}</span>}
                  </span>
                  <PencilSimple size={16} className="shrink-0 text-fg-3" />
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Supprimer"
                  className="mr-1.5"
                  disabled={saving}
                  onClick={() => {
                    // Suppression immédiate, annulable quelques secondes : pas de fenêtre de confirmation à chaque fois.
                    const before = items;
                    void onChange(items.filter((_, j) => j !== i)).then(() =>
                      toast('Supprimé', { action: { label: 'Annuler', onClick: () => void onChange(before) }, duration: 6000 }),
                    );
                  }}
                >
                  <Trash />
                </Button>
              </li>
            ),
          )}
        </ul>
      ) : (
        editing === null && <p className="rounded-card border border-dashed border-line px-4 py-5 text-center text-sm text-fg-3">{empty}</p>
      )}
      {editing === -1 ? (
        form(-1)
      ) : (
        <button
          type="button"
          onClick={() => setEditing(-1)}
          className={cn(
            'flex h-12 w-full items-center justify-center gap-2 rounded-card border border-dashed border-line text-[15px] font-medium text-fg-2 transition-colors hover:border-flag-gold hover:text-fg',
          )}
        >
          <Plus size={18} />
          {addLabel}
        </button>
      )}
    </div>
  );
}
