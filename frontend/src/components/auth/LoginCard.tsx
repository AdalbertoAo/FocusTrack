import { LoaderCircle, LogIn, ShieldCheck } from 'lucide-react';

interface LoginCardProps {
  onGoogleLogin: () => void;
  isLoading?: boolean;
}

export function LoginCard({ onGoogleLogin, isLoading = false }: LoginCardProps) {
  return (
    <section>
      <h1 className="mb-4 text-2xl font-semibold leading-8 tracking-tight text-[#e5e7eb] lg:text-[36px] lg:leading-[1.15]">
        Domine sua rotina de estudos.
      </h1>

      <p className="mb-10 max-w-lg text-[14px] leading-5 text-[#a3a8b7] lg:hidden">
        Planeje frentes, sincronize blocos no calendário e elimine gargalos com foco mensurável.
      </p>
      <p className="mb-10 hidden max-w-lg text-[15px] leading-relaxed text-[#a3a8b7] lg:block">
        Planeje frentes, sincronize com o Google Calendar e foque com métricas reais.
      </p>

      <div>
        <button
          type="button"
          disabled={isLoading}
          onClick={onGoogleLogin}
          className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#6366f1] px-5 py-3.5 text-[15px] font-medium text-white shadow-lg shadow-[#6366f1]/15 transition-colors duration-150 hover:bg-[#5558e6] focus:outline-none focus:ring-2 focus:ring-[#6366f1]/50 disabled:cursor-wait disabled:opacity-70"
        >
          {isLoading ? (
            <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <LogIn aria-hidden="true" className="h-5 w-5 lg:hidden" />
              <svg
                aria-hidden="true"
                className="hidden h-5 w-5 shrink-0 lg:block"
                viewBox="0 0 24 24"
              >
                <path
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  fill="currentColor"
                />
              </svg>
            </>
          )}
          <span>{isLoading ? 'Conectando...' : 'Entrar com Google'}</span>
        </button>

        <p className="mt-4 flex items-center gap-1.5 text-[12px] text-[#a3a8b7]/80">
          <ShieldCheck aria-hidden="true" className="text-[#4edea3]" size={15} />
          <span>Autenticação via Supabase Auth + Google Calendar</span>
        </p>
      </div>
    </section>
  );
}