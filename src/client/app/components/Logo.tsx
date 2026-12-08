export function Logo({ size = 52 }: { size?: number }) {
  return (
    <svg className="logo" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <defs>
        <radialGradient id="logo-gold" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#fff3b0" />
          <stop offset="60%" stopColor="#e8c46a" />
          <stop offset="100%" stopColor="#8a6420" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="none" stroke="url(#logo-gold)" strokeWidth="1.5" />
      <path d="M24 6 L28 20 L42 24 L28 28 L24 42 L20 28 L6 24 L20 20 Z" fill="url(#logo-gold)" />
      <circle cx="24" cy="24" r="4" fill="#1f7a4a" stroke="#7dffb4" strokeWidth="1" />
    </svg>
  );
}
