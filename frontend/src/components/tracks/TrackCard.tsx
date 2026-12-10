import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Archive,
  ArchiveRestore,
  ChevronDown,
  CheckCircle2,
  ListPlus,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { ApiTopic } from '@/types/api';

export type TrackType = 'Projeto' | 'Matéria';

export interface StudyTrack {
  id: string;
  title: string;
  type: TrackType;
  color: string;
  weeklyGoalHours: number;
  weeklyFocusedMinutes: number;
  completedLabel: string;
  percentage: number;
  goalReached?: boolean;
  topicsSummary: string;
  archived?: boolean;
}

interface TrackCardProps {
  track: StudyTrack;
  onEdit?: (track: StudyTrack) => void;
  onView: (track: StudyTrack) => void;
  onToggleArchive: (id: string) => void;
  onDelete: (id: string) => void;
  topics: ApiTopic[];
  onAddTopic: (trackId: string) => void;
  onEditTopic: (topic: ApiTopic) => void;
}

export function TrackCard({
  track,
  onEdit,
  onView,
  onToggleArchive,
  onDelete,
  topics,
  onAddTopic,
  onEditTopic,
}: TrackCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [topicsExpanded, setTopicsExpanded] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  return (
    <article
      className="relative flex flex-col justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low p-4 transition-colors duration-150 hover:border-outline sm:p-5"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: track.color }}
              />
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 font-label-sm text-label-sm"
                style={{ backgroundColor: `${track.color}26`, color: track.color }}
              >
                {track.type}
              </span>

              {track.goalReached && (
                <span className="inline-flex items-center gap-1 rounded-full border border-secondary/30 bg-secondary-container/25 px-2.5 py-0.5 font-label-sm text-label-sm text-secondary">
                  <CheckCircle2 aria-hidden="true" size={14} />
                  Meta atingida
                </span>
              )}
            </div>

            <h2 className="mt-2 font-headline-sm text-headline-sm text-on-surface">
              <button
                type="button"
                onClick={() => onView(track)}
                className="text-left transition-colors hover:text-primary"
              >
                <span className="inline-flex items-center gap-1">
                  {track.title}
                  <ArrowUpRight aria-hidden="true" className="text-on-surface-variant" size={14} />
                </span>
              </button>
            </h2>
          </div>

          <div className="flex shrink-0 items-start gap-1">
            <span
              className={`rounded-md px-2 py-0.5 font-mono-data text-mono-data font-medium ${
                track.goalReached ? "bg-secondary/10 text-secondary" : ""
              }`}
              style={
                track.goalReached
                  ? undefined
                  : { backgroundColor: `${track.color}1a`, color: track.color }
              }
            >
              {Math.round(track.percentage)}%
            </span>

            <div
              ref={menuRef}
              className="relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label={`Opções de ${track.title}`}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="rounded-lg p-1 text-on-surface-variant transition-colors duration-150 hover:bg-surface-container-high hover:text-on-surface"
              >
                <MoreVertical aria-hidden="true" size={20} />
              </button>

              {menuOpen && (
                <div className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-outline-variant bg-surface-container py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit?.(track);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-body-sm text-body-sm text-on-surface hover:bg-surface-container-high"
                  >
                    <Pencil aria-hidden="true" size={16} />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleArchive(track.id);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-body-sm text-body-sm text-on-surface hover:bg-surface-container-high"
                  >
                    {track.archived ? (
                      <ArchiveRestore aria-hidden="true" size={16} />
                    ) : (
                      <Archive aria-hidden="true" size={16} />
                    )}
                    <span>{track.archived ? 'Desarquivar' : 'Arquivar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(track.id);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-body-sm text-body-sm text-error hover:bg-surface-container-high"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                    <span>Excluir</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Weekly Goal & Progress */}
        <div className="mt-3 flex flex-col gap-1.5 sm:mt-4 sm:gap-2">
          <div className="flex items-center justify-between gap-2 font-body-sm text-body-sm">
            <span className="text-on-surface-variant">
              Meta:{' '}
              <span className="font-mono-data text-mono-data text-on-surface">
                {track.weeklyGoalHours === 0 ? 'Sem meta' : `${track.weeklyGoalHours}h/sem`}
              </span>{' '}
              —{' '}
              <span className="font-mono-data text-mono-data" style={{ color: track.color }}>
                {track.completedLabel}
              </span>{' '}
              concluídas
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest sm:h-2">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(track.percentage, 100)}%`,
                backgroundColor: track.color,
              }}
            />
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-outline-variant/50 pt-2 sm:mt-5 sm:pt-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={topicsExpanded}
            onClick={() => setTopicsExpanded((expanded) => !expanded)}
            className="inline-flex min-w-0 items-center gap-1.5 text-left font-label-md text-label-md text-on-surface-variant hover:text-on-surface"
          >
            <span className="truncate">{track.topicsSummary}</span>
            <ChevronDown
              aria-hidden="true"
              className={`shrink-0 transition-transform ${topicsExpanded ? 'rotate-180' : ''}`}
              size={16}
            />
          </button>
          <button
            type="button"
            onClick={() => onAddTopic(track.id)}
            aria-label={`Adicionar tópico a ${track.title}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-label-sm text-label-sm text-primary hover:bg-surface-container-high"
          >
            <ListPlus aria-hidden="true" size={16} />
            <span className="hidden sm:inline">Tópico</span>
          </button>
        </div>

        {topicsExpanded && (
          <div className="mt-3 space-y-1 border-t border-outline-variant/40 pt-2">
            {topics.length === 0 ? (
              <p className="py-2 font-body-sm text-body-sm text-on-surface-variant">
                Ainda não há tópicos nesta frente.
              </p>
            ) : (
              topics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => onEditTopic(topic)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-surface-container-high"
                >
                  <span className="min-w-0 flex-1 truncate font-body-sm text-body-sm text-on-surface">
                    {topic.title}
                  </span>
                  <span className="shrink-0 font-label-sm text-label-sm text-on-surface-variant">
                    {topic.status === 'done'
                      ? 'Concluído'
                      : topic.status === 'in_progress'
                        ? 'Em andamento'
                        : 'A estudar'}
                  </span>
                  <Pencil aria-hidden="true" className="shrink-0 text-on-surface-variant" size={14} />
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </article>
  );
}