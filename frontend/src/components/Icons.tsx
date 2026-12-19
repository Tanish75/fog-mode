interface IconProps {
  className?: string;
}

export function SignalLightIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="7" y="2.5" width="10" height="16" rx="5" />
      <circle cx="12" cy="7.5" r="1.8" fill="#FFC72C" stroke="none" />
      <circle cx="12" cy="13.5" r="1.8" fill="#1E7B4F" stroke="none" />
      <path d="M12 18.5v3M9 21.5h6" />
    </svg>
  );
}

export function TrainIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="2.5" width="12" height="12" rx="1.5" />
      <path d="M4 9.5h12M10 2.5v7M6.5 14.5l-2 3M13.5 14.5l2 3" />
      <circle cx="7" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="13" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AlertIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3l7.5 13.5H2.5L10 3zM10 8.5v3.5" />
      <circle cx="10" cy="14.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlayIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6 4.5l10 5.5-10 5.5V4.5z" />
    </svg>
  );
}
