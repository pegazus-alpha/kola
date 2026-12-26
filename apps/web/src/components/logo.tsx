import { ChatTeardropText } from '@phosphor-icons/react';

/** Repère provisoire, remplacé par le logo officiel et ses déclinaisons. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-xl bg-flag-gold text-flag-ink" style={{ width: size, height: size }}>
      <ChatTeardropText weight="fill" size={size * 0.56} />
    </span>
  );
}
