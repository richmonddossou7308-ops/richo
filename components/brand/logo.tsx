"use client";

import { useId } from "react";

export function Logo({ size = 36 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="richo-logo" style={{ width: size, height: size }} aria-hidden="true">
        <svg width={size} height={size} viewBox="0 0 32 32">
          <defs>
            <linearGradient id={`richo-${id}`} x1="6" y1="4" x2="26" y2="28">
              <stop stopColor="#EAD9B8" />
              <stop offset="0.55" stopColor="#D8BE8E" />
              <stop offset="1" stopColor="#A8844F" />
            </linearGradient>
          </defs>
          <circle className="orb-ring" cx="16" cy="16" r="13.5" fill="none" stroke="#EAD9B8" strokeWidth="1.4" strokeDasharray="10 74" strokeLinecap="round" />
          <circle className="orb-body" cx="16" cy="16" r="10" fill={`url(#richo-${id})`} />
          <circle className="orb-shine" cx="12.5" cy="12" r="3.2" fill="white" opacity="0.9" />
          <path className="orb-spark" d="M23 5.5 L24.1 8.4 L27 9.5 L24.1 10.6 L23 13.5 L21.9 10.6 L19 9.5 L21.9 8.4 Z" fill="#C6A15B" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight">Richo</span>
    </span>
  );
}
