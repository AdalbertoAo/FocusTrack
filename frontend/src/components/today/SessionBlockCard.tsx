import { CircleAlert, CircleCheck, Moon, Play, RefreshCw } from 'lucide-react';

export interface SessionTopic {
  id: string;
  title: string;
  durationLabel: string;
}

export interface StudySessionBlock {
  id: string;
  startAt: string;
  endAt: string;
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  midnightCrossing?: boolean;
  trackName: string;
  accent: 'secondary' | 'primary';
  syncStatus: 'synced' | 'pending' | 'disabled' | 'error';
  topics: SessionTopic[];
}

interface SessionBlockCardProps {
  session: StudySessionBlock;
  onStartSession: (session: StudySessionBlock) => void;
}

export function SessionBlockCard({ session, onStartSession }: SessionBlockCardProps) {
  const isSecondary = session.accent === 'secondary';
  const isCompleted = session.status === 'completed';
  const canStart = session.status === 'scheduled' || session.status === 'in_progress';

  const borderAccentClass = isSecondary ? 'border-l-secondary' : 'border-l-primary-container';
  const dotClass = isSecondary ? 'bg-secondary' : 'bg-primary-container';
  const topicDotClass = isSecondary ? 'bg-secondary/70' : 'bg-primary-container';
  const statusLabel =
    session.status === 'completed'
      ? 'Concluído'
      : session.status === 'in_progress'
        ? 'Em andamento'
        : session.status === 'cancelled'
          ? 'Cancelado'
          : session.syncStatus === 'synced'
            ? 'Sincronizado'
            : session.syncStatus === 'pending'
              ? 'Pendente'
              : session.syncStatus === 'error'
                ? 'Erro na sincronização'
                : 'Local';
  const statusStyle =
    session.status === 'completed'
      ? 'bg-secondary/15 text-secondary'
      : session.status === 'in_progress'
        ? 'bg-primary-container/15 text-primary'
        : session.status === 'cancelled' || session.syncStatus === 'disabled'
          ? 'bg-surface-container-highest text-on-surface-variant'
          : session.syncStatus === 'synced'
            ? 'bg-secondary/15 text-secondary'
            : session.syncStatus === 'error'
            ? 'bg-error-container/40 text-error'
            : 'bg-tertiary/15 text-tertiary';

  return (
    <div className="flex items-start gap-0 sm:gap-4">
      {/* Coluna de Horários */}
      {session.midnightCrossing ? (
        <div className="hidden w-14 shrink-0 flex-col items-end gap-1 pt-1 text-right sm:flex">
          <span className="font-mono-data text-mono-data text-on-surface-variant">
            {session.startTime}
          </span>
          <span className="font-label-sm text-label-sm text-tertiary">00:00</span>
          <span className="font-mono-data text-mono-data text-on-surface-variant">
            {session.endTime}
          </span>
        </div>
      ) : (
        <div className="hidden w-14 shrink-0 pt-1 text-right sm:block">
          <span className="font-mono-data text-mono-data text-on-surface-variant">
            {session.startTime}
          </span>
        </div>
      )}

      {/* Card da Sessão */}
      <article
        className={`relative flex-1 overflow-hidden rounded-xl border border-outline-variant border-l-4 ${borderAccentClass} bg-surface-container-low p-3.5 transition-colors duration-150 hover:bg-surface-container-high/50 sm:p-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-data text-mono-data font-medium text-on-surface-variant">
            {session.startTime} – {session.endTime}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-label-sm text-label-sm ${statusStyle}`}>
            {isCompleted ? (
              <CircleCheck aria-hidden="true" size={13} />
            ) : session.syncStatus === 'error' ? (
              <CircleAlert aria-hidden="true" size={13} />
            ) : session.syncStatus === 'pending' && session.status === 'scheduled' ? (
              <RefreshCw aria-hidden="true" size={13} />
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            )}
            {statusLabel}
          </span>
        </div>

        <h3 className="mt-1 font-headline-sm text-headline-sm text-on-surface">
          {session.trackName}
        </h3>

        {/* Divisor visual de meia-noite */}
        {session.midnightCrossing && (
          <div className="my-2 flex items-center gap-2 rounded border border-outline-variant/40 bg-surface-container-lowest px-2 py-1">
            <Moon aria-hidden="true" className="text-tertiary" size={15} />
            <span className="font-mono-data text-mono-data text-tertiary">00:00</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              Bloco contínuo atravessando a meia-noite
            </span>
          </div>
        )}

        {/* Tópicos incluídos */}
        <div className={`${session.topics.length > 1 ? 'divide-y divide-outline-variant/50' : ''} mt-1`}>
          {session.topics.map((topic) => (
            <div key={topic.id} className="flex items-center justify-between gap-2 py-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${topicDotClass}`} />
                <span className="min-w-0 font-body-sm text-body-sm text-on-surface-variant">
                  {topic.title}
                </span>
              </div>
              <span className="shrink-0 font-mono-data text-mono-data text-on-surface-variant">
                {topic.durationLabel}
              </span>
            </div>
          ))}
        </div>

        {canStart && (
          <div className="mt-2 flex items-center justify-end border-t border-outline-variant/50 pt-2">
            <button
              type="button"
              onClick={() => onStartSession(session)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3.5 py-1.5 font-label-md text-label-md font-semibold text-on-primary-container transition-opacity hover:opacity-95"
            >
              <Play aria-hidden="true" size={15} fill="currentColor" />
              {session.status === 'in_progress' ? 'Continuar' : 'Iniciar'}
            </button>
          </div>
        )}
      </article>
    </div>
  );
}