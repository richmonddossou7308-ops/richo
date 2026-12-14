export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="10" fill="url(#richo)" />
        <circle cx="13" cy="13" r="3" fill="white" opacity="0.9" />
        <defs>
          <linearGradient id="richo" x1="6" y1="4" x2="26" y2="28">
            <stop stopColor="#C9A86A" />
            <stop offset="1" stopColor="#8C6D3F" />
          </linearGradient>
        </defs>
      </svg>
      <span className="text-lg font-semibold tracking-tight">Richo</span>
    </span>
  );
}
