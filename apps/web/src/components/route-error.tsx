import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react';
import { useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';

/** Écran affiché quand un écran plante : jamais de trace technique, un moyen de repartir. */
export function RouteError() {
  const error = useRouteError();
  // La trace reste dans la console pour le développeur.
  console.error(error);
  return (
    <main role="alert" className="m-auto max-w-sm px-8 py-12 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
        <WarningCircle size={28} />
      </span>
      <p className="font-medium">Cet écran n’a pas pu s’afficher</p>
      <p className="mt-1 text-sm text-fg-3">Vos données ne sont pas touchées. Rechargez la page pour reprendre.</p>
      <Button className="mt-5" onClick={() => location.reload()}>
        <ArrowClockwise />
        Recharger
      </Button>
    </main>
  );
}
