import { ShieldCheck } from 'lucide-react';
import { FeatureStepsList } from './FeatureStepsList';

interface LoginCardProps {
  onGoogleLogin: () => void;
  isLoading?: boolean;
}

export function LoginCard({ onGoogleLogin, isLoading = false }: LoginCardProps) {
  return (
    <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant/60 rounded-xl p-6 md:p-8 flex flex-col justify-between">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container/10 border border-primary/20 text-primary mb-5">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          <span className="font-label-sm text-label-sm">Acesso Rápido</span>
        </div>

        <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface mb-3">
          Domine sua rotina de estudos.
        </h1>

        <p className="font-body-md text-body-md text-on-surface-variant mb-8 max-w-lg">
          Organize frentes de engenharia e idiomas, sincronize blocos de tempo e elimine gargalos
          com foco mensurável.
        </p>

        <FeatureStepsList />
      </div>

      <div className="pt-2">
        <button
          type="button"
          disabled={isLoading}
          onClick={onGoogleLogin}
          className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-primary-container hover:bg-primary disabled:opacity-60 text-on-primary-fixed font-headline-sm text-headline-sm transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <svg aria-hidden="true" className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
            <path
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              fill="currentColor"
            />
          </svg>
          <span>{isLoading ? 'Conectando...' : 'Entrar com Google'}</span>
        </button>

        <p className="mt-3 text-center font-label-sm text-label-sm text-on-surface-variant flex items-center justify-center gap-1.5">
          <ShieldCheck aria-hidden="true" className="text-secondary" size={14} />
          <span>Autenticação via Supabase Auth + permissão Google Calendar</span>
        </p>
      </div>
    </section>
  );
}