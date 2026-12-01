export default function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <rect x="1" y="1" width="28" height="28" rx="4" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
      <path d="M10 11L21 9M10 11L17 21M21 9L17 21" stroke="var(--accent)" strokeWidth="1" />
      <circle cx="10" cy="11" r="3" fill="var(--accent)" />
      <circle cx="21" cy="9" r="2.4" fill="var(--sand)" />
      <circle cx="17" cy="21" r="3" fill="var(--accent)" />
    </svg>
  );
}
