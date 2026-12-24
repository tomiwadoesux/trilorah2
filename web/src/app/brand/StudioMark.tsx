// The selected logo geometry stays intact. Only the study's colors change.
export default function StudioMark({ className = '' }: { className?: string }) {
  return <svg className={`bs-mark ${className}`} viewBox="0 -18 606 407" fill="none" aria-hidden="true">
    <g>
      <circle cx="180.539" cy="188.539" r="128" transform="rotate(-53.2637 180.539 188.539)" fill="var(--shape-fill)" stroke="var(--shape-cut)" strokeWidth="4" />
      <circle cx="116.979" cy="138.978" r="43" transform="rotate(-53.2637 116.979 138.978)" fill="var(--shape-cut)" stroke="var(--shape-cut)" strokeWidth="4" />
    </g>
    <g transform="translate(0 -16)">
      <rect x="202" y="257" width="256" height="256" transform="rotate(-90 202 257)" fill="var(--shape-fill)" stroke="var(--shape-cut)" strokeWidth="4" />
      <circle cx="386" cy="56" r="44" fill="var(--shape-cut)" stroke="var(--shape-cut)" strokeWidth="2" />
    </g>
    <g>
      <path d="M584.641 314.75H334.359L459.5 98L584.641 314.75Z" fill="var(--shape-fill)" stroke="var(--shape-cut)" strokeWidth="4" />
      <circle cx="526" cy="207" r="44" fill="var(--shape-cut)" stroke="var(--shape-fill)" strokeWidth="2" />
    </g>
  </svg>;
}
