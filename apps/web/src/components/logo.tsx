/** Le K de Kola : le gris suit la couleur du texte (clair en mode sombre), le trait or reste or. */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 256 256" width={size} height={size} aria-hidden className={className}>
      <g transform="translate(128 128) scale(1.12) translate(-128 -124)" className="text-[#2A2A2C] dark:text-[#F5F5F3]">
        <rect x="56" y="52" width="38" height="152" fill="currentColor" />
        <path d="M 78 128 L 178 206" fill="none" stroke="currentColor" strokeWidth="38" />
        <path d="M 114 114 L 190 44" fill="none" stroke="#FEC800" strokeWidth="38" />
      </g>
    </svg>
  );
}
