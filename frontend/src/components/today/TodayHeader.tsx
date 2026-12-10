import { CalendarPlus, Play, Zap } from "lucide-react";

interface TodayHeaderProps {
  dateTitle: string;
  focusedSummary: string;
  subtitle: string;
  onQuickFocus: () => void;
  onScheduleSession: () => void;
}

export function TodayHeader({
  dateTitle,
  focusedSummary,
  subtitle,
  onQuickFocus,
  onScheduleSession,
}: TodayHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-outline-variant/40 bg-surface/95 px-4 pt-4 pb-3 backdrop-blur-md sm:px-6 sm:py-4">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="font-headline-lg-mobile text-2xl leading-8 tracking-tight text-on-surface sm:font-headline-lg sm:text-headline-lg">
                Hoje
              </h1>
              <span className="max-w-full truncate rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                {dateTitle}
              </span>
            </div>
            <p className="mt-0.5 font-body-sm text-body-sm text-on-surface-variant">
              FocusTrack · Estudos &amp; Foco
            </p>
            <p className="hidden font-label-sm text-label-sm text-on-surface-variant sm:block">
              {subtitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-2.5 py-2 sm:px-3">
            <Zap aria-hidden="true" className="text-secondary" size={18} />
            <div className="text-right">
              <p className="font-label-sm leading-none text-on-surface-variant">Focado</p>
              <p className="mt-0.5 font-mono-data text-mono-data font-semibold text-on-surface">
                {focusedSummary}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-1 grid grid-cols-2 gap-2.5 sm:mt-0 sm:flex sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={onScheduleSession}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-label-md text-label-md text-on-surface transition-colors duration-150 hover:bg-surface-container-high sm:h-auto sm:gap-2 sm:px-4 sm:py-2"
          >
            <CalendarPlus aria-hidden="true" className="shrink-0" size={16} />
            <span>Agendar</span>
          </button>
          <button
            type="button"
            onClick={onQuickFocus}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary-container px-2.5 font-label-md text-label-md font-semibold text-on-primary-container transition-opacity duration-150 hover:opacity-95 sm:h-auto sm:gap-2 sm:px-4 sm:py-2"
          >
            <Play aria-hidden="true" className="shrink-0" size={16} />
            <span>Foco Rápido</span>
          </button>
        </div>
      </div>
    </header>
  );
}