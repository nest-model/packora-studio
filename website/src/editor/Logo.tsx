export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="PACKORA">
      <rect width="32" height="32" rx="7" fill="#1c1e21" />
      <path d="M10 23V9h7.2a4.6 4.6 0 0 1 0 9.2H13.2" fill="none" stroke="#f4f4f2" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22.5" cy="22.5" r="2.2" fill="#d4552a" />
    </svg>
  );
}
