"use client";

import { useEffect, useState } from "react";
import { Logo } from "./logo";

export function Splash() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || sessionStorage.getItem("richo-splash")) return;
    const open = window.setTimeout(() => setShow(true), 0);
    const close = window.setTimeout(() => {
      sessionStorage.setItem("richo-splash", "1");
      setShow(false);
    }, 900);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(close);
    };
  }, []);

  if (!show) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#FFFDF8]">
      <div className="orb live scale-150" />
      <span className="sr-only">Richo démarre</span>
      <div className="absolute bottom-16">
        <Logo />
      </div>
    </div>
  );
}
