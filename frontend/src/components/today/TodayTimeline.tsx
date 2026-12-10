import { Clock3 } from 'lucide-react';
import { SessionBlockCard, StudySessionBlock } from './SessionBlockCard';

interface TodayTimelineProps {
  rangeLabel: string;
  sessions: StudySessionBlock[];
  onStartSession: (session: StudySessionBlock) => void;
}

export function TodayTimeline({ rangeLabel, sessions, onStartSession }: TodayTimelineProps) {
  return (
    <section className="space-y-3 sm:space-y-4 xl:col-span-8">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock3 aria-hidden="true" className="hidden text-primary sm:block" size={20} />
          <h2 className="font-headline-sm text-headline-sm text-on-surface sm:font-headline-md sm:text-headline-md">
            Linha do Tempo / Agenda de Hoje
          </h2>
        </div>
        <span className="shrink-0 font-mono-data text-mono-data text-on-surface-variant sm:hidden">
          {sessions.length} blocos
        </span>
        <span className="hidden shrink-0 font-mono-data text-mono-data text-on-surface-variant sm:inline">
          {rangeLabel}
        </span>
      </div>

      <div className="space-y-3 sm:space-y-5 sm:rounded-xl sm:border sm:border-outline-variant sm:bg-surface-container-low sm:p-4">
        {sessions.length === 0 ? (
          <p className="rounded-xl border border-outline-variant bg-surface-container-low py-4 text-center font-body-sm text-body-sm text-on-surface-variant sm:border-0 sm:bg-transparent">
            Não há sessões agendadas para hoje.
          </p>
        ) : sessions.map((session, idx) => {
          const nextSession = sessions[idx + 1];
          const gapMinutes = nextSession
            ? Math.floor(
                (Date.parse(nextSession.startAt) - Date.parse(session.endAt)) / 60_000,
              )
            : null;

          return (
            <div key={session.id} className="space-y-3 sm:space-y-5">
              <SessionBlockCard session={session} onStartSession={onStartSession} />

              {gapMinutes !== null && gapMinutes > 0 && (
                <div className="flex items-center gap-4">
                  <div className="w-14 shrink-0 text-right">
                    <span className="font-mono-data text-mono-data text-outline">
                      {session.endTime}
                    </span>
                  </div>
                  <div className="flex flex-1 items-center gap-3">
                    <div className="h-px flex-1 bg-outline-variant/40" />
                    <span className="font-label-sm text-label-sm text-outline">
                      Intervalo • {gapMinutes >= 60
                        ? `${Math.floor(gapMinutes / 60)}h${gapMinutes % 60 ? ` ${gapMinutes % 60}m` : ''}`
                        : `${gapMinutes}m`}
                    </span>
                    <div className="h-px flex-1 bg-outline-variant/40" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}