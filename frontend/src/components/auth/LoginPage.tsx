"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthHeader } from './AuthHeader';
import { LoginCard } from './LoginCard';
import { QuickOnboardingCard, type OnboardingPreferences } from './QuickOnboardingCard';
import { useAuth } from '@/features/auth/AuthProvider';
import { PENDING_ONBOARDING_KEY } from '@/features/auth/onboarding';

export function LoginPage() {
  const router = useRouter();
  const { session, loading, error: authError, signInWithGoogle } = useAuth();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  useEffect(() => {
    if (!loading && session) {
      router.replace('/today');
    }
  }, [loading, router, session]);

  const handleGoogleLogin = async () => {
    setIsAuthenticating(true);
    setFeedback(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível iniciar o login Google.');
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
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col justify-between antialiased selection:bg-primary-container selection:text-on-primary-fixed">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-primary-container/10 via-transparent to-transparent" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-10 md:px-6 md:py-16">
        <div className="w-full max-w-5xl mx-auto flex flex-col items-center">
          <AuthHeader />

          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <LoginCard onGoogleLogin={handleGoogleLogin} isLoading={isAuthenticating} />
            <QuickOnboardingCard
              onSavePreferences={handleSavePreferences}
              feedbackMessage={feedback}
            />
          </div>
          {(authError || feedback) && (
            <p
              role="alert"
              className="mt-4 max-w-2xl text-center font-body-sm text-body-sm text-error"
            >
              {authError ?? feedback}
            </p>
          )}
        </div>
      </main>

      <footer className="relative z-10 py-5 px-4 text-center">
        <p className="font-label-sm text-label-sm text-on-surface-variant">
          FocusTrack © 2026 · Produtividade para Engenharia &amp; Idiomas
        </p>
      </footer>
    </div>
  );
}