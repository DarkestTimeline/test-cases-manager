// The app logo: the four run results (pass, fail, blocked, skipped) as a grid
// of tiles, with a check on the passing one. The colors are the same hues the
// status badges use. Used in the sidebar, the sign in / sign up card and, as a
// static copy, in app/icon.svg.

export default function BrandMark({ size = 32, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="140" height="140" rx="30" fill="#1e293b" />
      <rect
        x="1"
        y="1"
        width="138"
        height="138"
        rx="29"
        fill="none"
        stroke="#334155"
        strokeWidth="2"
      />
      <rect x="22" y="22" width="44" height="44" rx="12" fill="#10b981" />
      <polyline
        points="33,45 42,54 56,35"
        fill="none"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="74" y="22" width="44" height="44" rx="12" fill="#ef4444" />
      <rect x="22" y="74" width="44" height="44" rx="12" fill="#f59e0b" />
      <rect x="74" y="74" width="44" height="44" rx="12" fill="#a855f7" />
    </svg>
  );
}
