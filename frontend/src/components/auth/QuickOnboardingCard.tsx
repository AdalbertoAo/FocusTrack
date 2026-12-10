import { useState } from 'react';
import { ArrowRight, Globe2, SlidersHorizontal } from 'lucide-react';

type PomodoroPreset = '25/5' | '50/10' | 'custom';

export interface OnboardingPreferences {
  timezone: string;
  focusMinutes: number;
  breakMinutes: number;
}

interface QuickOnboardingCardProps {
  onSavePreferences: (prefs: OnboardingPreferences) => void;
  feedbackMessage?: string | null;
}

const TIMEZONES = [
  { value: 'Africa/Luanda', label: 'Africa/Luanda (WAT +01:00)' },
  { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo (BRT -03:00)' },
  { value: 'America/Manaus', label: 'America/Manaus (AMT -04:00)' },
  { value: 'America/Fortaleza', label: 'America/Fortaleza (BRT -03:00)' },
  { value: 'Europe/Lisbon', label: 'Europe/Lisbon (WET +00:00)' },
  { value: 'America/New_York', label: 'America/New_York (EST -05:00)' },
];

const PRESETS: { id: PomodoroPreset; title: string; subtitle: string }[] = [
  { id: '25/5', title: '25 / 5', subtitle: 'Clássico' },
  { id: '50/10', title: '50 / 10', subtitle: 'Deep Work' },
  { id: 'custom', title: 'Custom', subtitle: 'Personalizado' },
];

export function QuickOnboardingCard({
  onSavePreferences,
  feedbackMessage,
}: QuickOnboardingCardProps) {
  const [timezone, setTimezone] = useState('Africa/Luanda');
  const [preset, setPreset] = useState<PomodoroPreset>('25/5');
  const [customFocus, setCustomFocus] = useState(40);
  const [customBreak, setCustomBreak] = useState(10);

  const focusMinutes = preset === '25/5' ? 25 : preset === '50/10' ? 50 : customFocus || 40;
  const breakMinutes = preset === '25/5' ? 5 : preset === '50/10' ? 10 : customBreak || 10;
  const previewText = `${focusMinutes}m / ${breakMinutes}m`;

  const handleSubmit = () => {
    onSavePreferences({ timezone, focusMinutes, breakMinutes });
  };

  return (
    <aside className="lg:col-span-5 bg-surface-container-low border border-outline-variant/60 rounded-xl p-6 md:p-8 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary/10 border border-secondary/20 text-secondary font-label-sm text-label-sm">
            <SlidersHorizontal aria-hidden="true" size={14} />
            <span>Pós-primeiro login</span>
          </span>
          <span className="font-mono-data text-mono-data text-on-surface-variant">~30s</span>
        </div>

        <h2 className="font-headline-md text-headline-md text-on-surface mb-2">
          Onboarding Rápido
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
          Ajuste seu ambiente inicial para que o calendário e o timer funcionem no seu ritmo.
        </p>

        <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
          {/* Fuso Horário */}
          <div>
            <label
              className="block font-label-md text-label-md text-on-surface mb-2"
              htmlFor="timezone-select"
            >
              Fuso Horário
            </label>
            <div className="relative">
              <Globe2
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                size={18}
              />
              <select
                id="timezone-select"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono-data text-mono-data focus:border-primary focus:ring-2 focus:ring-primary/25 transition-colors"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Duração Pomodoro */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-label-md text-label-md text-on-surface">
                Duração padrão do Pomodoro
              </label>
              <span className="font-mono-data text-mono-data text-primary">{previewText}</span>
            </div>

            <div
              aria-label="Duração padrão do Pomodoro"
              className="grid grid-cols-3 gap-2.5"
              role="radiogroup"
            >
              {PRESETS.map((item) => {
                const isActive = preset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setPreset(item.id)}
                    className={`flex flex-col items-center justify-center py-3 px-2 rounded-lg border transition-colors ${
                      isActive
                        ? 'border-primary bg-primary-container/15 text-on-surface'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                    }`}
                  >
                    <span className="font-mono-data text-mono-data font-semibold">
                      {item.title}
                    </span>
                    <span
                      className={`font-label-sm text-label-sm mt-0.5 ${
                        isActive ? 'text-on-surface-variant' : ''
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {preset === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3 p-3 rounded-lg bg-surface-container border border-outline-variant/60">
                <div>
                  <label
                    className="block font-label-sm text-label-sm text-on-surface-variant mb-1"
                    htmlFor="custom-focus"
                  >
                    Foco (min)
                  </label>
                  <input
                    id="custom-focus"
                    type="number"
                    min={5}
                    max={120}
                    value={customFocus}
                    onChange={(e) => setCustomFocus(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono-data text-mono-data focus:border-primary focus:ring-2 focus:ring-primary/25"
                  />
                </div>
                <div>
                  <label
                    className="block font-label-sm text-label-sm text-on-surface-variant mb-1"
                    htmlFor="custom-break"
                  >
                    Pausa (min)
                  </label>
                  <input
                    id="custom-break"
                    type="number"
                    min={1}
                    max={30}
                    value={customBreak}
                    onChange={(e) => setCustomBreak(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-mono-data text-mono-data focus:border-primary focus:ring-2 focus:ring-primary/25"
                  />
                </div>
              </div>
            )}
          </div>
        </form>
      </div>

      <div className="pt-6 mt-6 border-t border-outline-variant/40">
        <button
          type="button"
          onClick={handleSubmit}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-surface-container-high hover:bg-surface-bright border border-outline-variant text-on-surface font-headline-sm text-headline-sm transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <span>Começar a Estudar</span>
          <ArrowRight aria-hidden="true" size={18} />
        </button>

        {feedbackMessage && (
          <p className="mt-2.5 text-center font-label-sm text-label-sm text-secondary">
            {feedbackMessage}
          </p>
        )}
      </div>
    </aside>
  );
}