"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  getEmptyRequestActivitySnapshot,
  getRequestActivitySnapshot,
  subscribeToRequestActivity,
} from "@/lib/requestActivity";

export function ServerRequestLoading() {
  const { cycle } = useSyncExternalStore(
    subscribeToRequestActivity,
    getRequestActivitySnapshot,
    getEmptyRequestActivitySnapshot,
  );
  const pathname = usePathname();
  const [visibleCycle, setVisibleCycle] = useState<number | null>(null);
  const [slowCycle, setSlowCycle] = useState<number | null>(null);

  useEffect(() => {
    if (cycle === null) return;

    const showTimer = window.setTimeout(() => setVisibleCycle(cycle), 250);
    const slowTimer = window.setTimeout(() => setSlowCycle(cycle), 8000);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(slowTimer);
    };
  }, [cycle]);

  const visible = cycle !== null && visibleCycle === cycle;
  const takingLong = cycle !== null && slowCycle === cycle;
  if (!visible || pathname === "/auth/callback") return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-surface-container-lowest/75 px-5 backdrop-blur-sm"
      aria-busy="true"
      role="status"
      aria-live="polite"
    >
      <section className="w-full max-w-sm rounded-3xl border border-outline-variant/70 bg-surface-container-low p-8 text-center shadow-2xl shadow-black/40">
        <div className="relative mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
          <Sparkles aria-hidden="true" size={25} />
          <LoaderCircle
            aria-hidden="true"
            className="absolute -right-2 -top-2 animate-spin text-secondary"
            size={22}
          />
        </div>
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {takingLong ? "Estamos a preparar o servidor" : "A sincronizar o teu espaço"}
        </h2>
        <p className="mt-3 font-body-md text-body-md leading-relaxed text-on-surface-variant">
          {takingLong
            ? "O servidor pode estar a iniciar. A primeira resposta pode demorar um pouco."
            : "Estamos a comunicar com o FocusTrack. Isto deve demorar apenas alguns instantes."}
        </p>
        <div className="mt-6 flex justify-center gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>
      </section>
    </div>
  );
}
