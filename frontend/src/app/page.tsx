import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChartNoAxesCombined, Timer, Zap } from "lucide-react";

export const metadata: Metadata = {
  title: "FocusTrack — Estudos & Foco",
  description:
    "Planeia frentes de estudo, agenda sessões, sincroniza o Google Calendar e acompanha o teu foco.",
};

const features = [
  {
    icon: CalendarDays,
    title: "Planeia",
    description: "Organiza frentes, tópicos e sessões de estudo num só lugar.",
    color: "text-[#a5a6ff]",
    background: "bg-[#6366f1]/15",
  },
  {
    icon: Timer,
    title: "Foca",
    description: "Usa o temporizador Pomodoro e acompanha o tempo dedicado a cada tópico.",
    color: "text-[#ffb95f]",
    background: "bg-[#ffb95f]/15",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Acompanha",
    description: "Consulta métricas para perceber o teu ritmo e ajustar a rotina.",
    color: "text-[#4edea3]",
    background: "bg-[#4edea3]/15",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#0b0f17] px-5 text-[#e5e7eb] sm:px-8">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between py-6">
        <Link href="/" className="inline-flex items-center gap-3" aria-label="FocusTrack início">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/15 text-[#a5a6ff]">
            <Zap aria-hidden="true" size={22} />
          </span>
          <span>
            <span className="block text-lg font-semibold leading-tight tracking-tight">FocusTrack</span>
            <span className="block text-xs text-[#a3a8b7]">Estudos &amp; Foco</span>
          </span>
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-[#e5e7eb] transition-colors hover:bg-white/5"
        >
          Entrar
        </Link>
      </header>

      <section className="mx-auto max-w-6xl pb-20 pt-16 sm:pb-28 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#6366f1]/25 bg-[#6366f1]/10 px-3 py-1.5 text-xs font-medium text-[#c0c1ff]">
            Planeamento de estudos com foco mensurável
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Organiza os estudos.
            <span className="block text-[#a5a6ff]">Foca no que importa.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-[#a3a8b7] sm:text-lg">
            O FocusTrack ajuda-te a organizar frentes e tópicos, planear sessões, sincronizar o
            calendário de estudo com o Google Calendar e acompanhar o tempo de foco.
          </p>
          <Link
            href="/login"
            className="mt-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366f1] px-5 py-3.5 text-sm font-medium text-white shadow-lg shadow-[#6366f1]/20 transition-colors hover:bg-[#5558e6] focus:outline-none focus:ring-2 focus:ring-[#6366f1]/50"
          >
            Começar a estudar
            <ArrowRight aria-hidden="true" size={17} />
          </Link>
        </div>

        <div className="mx-auto mt-16 grid max-w-5xl gap-4 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, description, color, background }) => (
            <article
              key={title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"
            >
              <span
                className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl ${background} ${color}`}
              >
                <Icon aria-hidden="true" size={21} />
              </span>
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#a3a8b7]">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/10 py-6 text-sm text-[#a3a8b7]">
        <span>FocusTrack · Estudos &amp; Foco</span>
        <nav aria-label="Links legais" className="flex flex-wrap gap-5">
          <Link href="/privacy" className="hover:text-white hover:underline">
            Política de Privacidade
          </Link>
          <Link href="/terms" className="hover:text-white hover:underline">
            Termos de Serviço
          </Link>
        </nav>
      </footer>
    </main>
  );
}
