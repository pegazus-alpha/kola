import { Dialog as D } from 'radix-ui';
import type { ReactNode } from 'react';

/** Panneau latéral (fiche client sur tablette et téléphone). */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-30 bg-black/30" />
        <D.Content className="fixed inset-y-0 right-0 z-30 w-full overflow-y-auto bg-panel shadow-pop outline-none md:w-[380px]">
          <D.Title className="sr-only">{title}</D.Title>
          <D.Description className="sr-only">{title}</D.Description>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export const SheetClose = D.Close;
