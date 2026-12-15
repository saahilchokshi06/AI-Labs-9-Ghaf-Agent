export function TreeLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <ellipse cx="12" cy="9" rx="8.5" ry="5" fill="currentColor" />
      <rect x="11" y="11" width="2" height="9" rx="1" fill="currentColor" />
      <path d="M7 20h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
