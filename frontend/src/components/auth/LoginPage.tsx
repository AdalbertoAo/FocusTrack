"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { CalendarDays, FolderKanban, SlidersHorizontal, Timer } from 'lucide-react';
import { AuthHeader } from './AuthHeader';
import { LoginCard } from './LoginCard';
import { QuickOnboardingCard, type OnboardingPreferences } from './QuickOnboardingCard';
import { useAuth } from '@/features/auth/AuthProvider';
import { PENDING_ONBOARDING_KEY } from '@/features/auth/onboarding';

export function LoginPage() {
  const router = useRouter();
  const { session, loading, error: authError, signInWithGoogle } = useAuth();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    if (!loading && session) {
      router.replace('/today');
    }
  }, [loading, router, session]);

  const handleGoogleLogin = async () => {
    setIsAuthenticating(true);
    setLoginError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : 'Não foi possível iniciar o login Google.'
      );
      setIsAuthenticating(false);
    }
  };

  const handleSavePreferences = (prefs: OnboardingPreferences) => {
    try {
      window.localStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(prefs));
      setFeedback(
        `Preferências guardadas (${prefs.timezone}, ${prefs.focusMinutes}m / ${prefs.breakMinutes}m).`
      );
    } catch {
      setFeedback('Não foi possível guardar as preferências neste browser.');
    }
  };

  return (
    <main className="grid min-h-screen w-full grid-cols-1 bg-[#0b0f17] text-[#e5e7eb] antialiased selection:bg-[#6366f1] selection:text-white lg:grid-cols-2">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-14 lg:px-16 xl:px-24">
        <div className="mx-auto flex w-full max-w-md flex-col">
          <AuthHeader />
          <LoginCard onGoogleLogin={handleGoogleLogin} isLoading={isAuthenticating} />

          {(authError || loginError) && (
            <p role="alert" className="mt-4 text-sm text-[#ffb4ab]">
              {authError ?? loginError}
            </p>
          )}

          <button
            type="button"
            aria-expanded={showOnboarding}
            onClick={() => setShowOnboarding((isVisible) => !isVisible)}
            className="mt-6 inline-flex w-fit items-center gap-2 text-sm text-[#a3a8b7] transition-colors hover:text-white focus:outline-none focus:ring-2 focus:ring-[#6366f1]/50"
          >
            <SlidersHorizontal aria-hidden="true" size={15} />
            {showOnboarding ? 'Ocultar preferências' : 'Configurar preferências iniciais'}
          </button>

          {showOnboarding && (
            <div className="mt-4">
              <QuickOnboardingCard
                onSavePreferences={handleSavePreferences}
                feedbackMessage={feedback}
              />
            </div>
          )}

          <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 text-xs text-[#a3a8b7]/70">
            <span>FocusTrack © 2026 · Produtividade para Engenharia &amp; Idiomas</span>
            <Link
              href="/privacy"
              className="text-[#a3a8b7] underline-offset-4 hover:text-white hover:underline"
            >
              Política de Privacidade
            </Link>
            <Link
              href="/terms"
              className="text-[#a3a8b7] underline-offset-4 hover:text-white hover:underline"
            >
              Termos de Serviço
            </Link>
          </footer>
        </div>
      </section>

      <section
        aria-label="Planeje, agende e foque"
        className="relative hidden min-h-screen overflow-hidden bg-[#0b0f17] lg:block"
      >
        <Image
          src="/student.png"
          alt="Estudante concentrada a estudar numa secretária à noite"
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0b0f17]/20 via-[#0b0f17]/30 to-[#0b0f17]/55" />
        <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0b0f17] to-transparent" />

        <div className="relative z-10 flex min-h-screen items-center justify-center p-12">
          <div className="relative h-[420px] w-full max-w-md">
            <div className="absolute left-4 top-4 flex items-center gap-3.5 rounded-xl border border-white/10 bg-[#0b0f17]/55 px-4 py-3 shadow-2xl backdrop-blur-md">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#6366f1]/30 bg-[#6366f1]/20 text-[#a5a6ff]">
                <FolderKanban aria-hidden="true" size={20} />
              </span>
              <span className="text-sm font-medium tracking-tight text-white">Planeje</span>
            </div>

            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-3.5 rounded-xl border border-white/10 bg-[#0b0f17]/55 px-4 py-3 shadow-2xl backdrop-blur-md">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#4edea3]/30 bg-[#4edea3]/20 text-[#4edea3]">
                <CalendarDays aria-hidden="true" size={20} />
              </span>
              <span className="text-sm font-medium tracking-tight text-white">Agende</span>
            </div>

            <div className="absolute bottom-4 left-12 flex items-center gap-3.5 rounded-xl border border-white/10 bg-[#0b0f17]/55 px-4 py-3 shadow-2xl backdrop-blur-md">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffb95f]/30 bg-[#ffb95f]/20 text-[#ffb95f]">
                <Timer aria-hidden="true" size={20} />
              </span>
              <span className="text-sm font-medium tracking-tight text-white">Foque</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}