import { Switch as S } from 'radix-ui';

export function Switch(props: S.SwitchProps) {
  return (
    <S.Root className="relative h-7 w-12 shrink-0 rounded-full bg-fg/[.14] transition-colors data-[state=checked]:bg-flag-gold" {...props}>
      <S.Thumb className="block size-5 translate-x-1 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-6" />
    </S.Root>
  );
}
