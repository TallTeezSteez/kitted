// The Kitted mark: a blaze check on a forest tile (same art as the PWA icon).
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="18" fill="#1F2A1B" />
      <path d="M20 33.5 28.5 42 45 24" fill="none" stroke="#F0703F" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
