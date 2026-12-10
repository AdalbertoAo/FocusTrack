import { useState, type FormEvent } from 'react';
import { BookOpen, Check, Code2, FolderKanban, X } from 'lucide-react';
import type { StudyTrack, TrackType } from './TrackCard';

const TRACK_COLORS = [
  { name: 'Índigo', value: '#8083ff' },
  { name: 'Esmeralda', value: '#4edea3' },
  { name: 'Âmbar', value: '#ffb95f' },
  { name: 'Coral', value: '#ffb4ab' },
  { name: 'Lavanda', value: '#c0c1ff' },
  { name: 'Menta', value: '#6ffbbe' },
] as const;

interface NewTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTrack?: StudyTrack | null;
  onCreateTrack: (data: {
    title: string;
    type: TrackType;
    color: string;
    weeklyGoalMinutes: number;
  }) => Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Não foi possível guardar a frente.';
}

export function NewTrackModal({
  isOpen,
  editingTrack,
  ...props
}: NewTrackModalProps) {
  if (!isOpen) return null;
  return (
    <TrackModalContent
      key={editingTrack?.id ?? 'new'}
      editingTrack={editingTrack}
      {...props}
    />
  );
}

function TrackModalContent({
  editingTrack,
  onClose,
  onCreateTrack,
}: Omit<NewTrackModalProps, 'isOpen'>) {
  const [title, setTitle] = useState(editingTrack?.title ?? '');
  const [type, setType] = useState<TrackType>(editingTrack?.type ?? 'Projeto');
  const initialGoal = Math.round((editingTrack?.weeklyGoalHours ?? 8) * 60);
  const [goalHours, setGoalHours] = useState(Math.floor(initialGoal / 60));
  const [goalMinutes, setGoalMinutes] = useState(initialGoal % 60);
  const [color, setColor] = useState(editingTrack?.color ?? TRACK_COLORS[0].value);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Indica um nome para a frente.');
      return;
    }
    if (
      !Number.isInteger(goalHours) ||
      !Number.isInteger(goalMinutes) ||
      goalHours < 0 ||
      goalHours > 100 ||
      goalMinutes < 0 ||
      goalMinutes > 59
    ) {
      setError('Indica uma meta válida entre 0h e 100h59.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onCreateTrack({
        title: title.trim(),
        type,
        color,
        weeklyGoalMinutes: goalHours * 60 + goalMinutes,
      });
      onClose();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      aria-labelledby="modal-title"
      aria-modal="true"
      role="dialog"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FolderKanban aria-hidden="true" className="text-primary" size={20} />
            <h2 id="modal-title" className="font-headline-sm text-headline-sm text-on-surface">
              {editingTrack ? 'Editar Frente' : 'Criar Frente'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          <div className="space-y-1.5">
            <label
              htmlFor="track-name"
              className="block font-label-md text-label-md text-on-surface-variant"
            >
              Nome da Frente
            </label>
            <input
              id="track-name"
              type="text"
              required
              autoFocus={!editingTrack}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Compiladores em Rust"
              className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-label-md text-label-md text-on-surface-variant">Tipo</span>
            <div aria-label="Tipo de Frente" className="grid grid-cols-2 gap-1 rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-1" role="group">
              {([
                { value: 'Projeto', Icon: Code2 },
                { value: 'Matéria', Icon: BookOpen },
              ] as const).map(({ value, Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={type === value}
                  onClick={() => setType(value)}
                  className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 font-label-md text-label-md transition-colors ${
                    type === value
                      ? 'border-outline-variant/50 bg-surface-container-high text-on-surface shadow-sm'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Icon aria-hidden="true" className={type === value ? 'text-primary' : ''} size={16} />
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-label-md text-label-md text-on-surface-variant">Seletor de Cor</span>
              <span className="font-mono-data text-mono-data" style={{ color }}>
                {TRACK_COLORS.find((item) => item.value === color)?.name ?? 'Personalizada'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {TRACK_COLORS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-label={`Cor ${item.name}`}
                  aria-pressed={color === item.value}
                  onClick={() => setColor(item.value)}
                  className={`h-8 w-8 rounded-full transition-transform hover:scale-105 ${
                    color === item.value
                      ? 'ring-2 ring-on-surface ring-offset-2 ring-offset-surface-container-low'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: item.value }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-label-md text-label-md text-on-surface-variant">Meta Semanal</span>
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <input
                  id="track-goal-hours"
                  type="number"
                  min={0}
                  max={100}
                  value={goalHours}
                  onChange={(event) => setGoalHours(Number(event.target.value))}
                  aria-label="Meta semanal em horas"
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2.5 pl-3.5 pr-14 font-mono-data text-mono-data text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">horas</span>
              </div>
              <div className="relative">
                <input
                  id="track-goal-minutes"
                  type="number"
                  min={0}
                  max={59}
                  value={goalMinutes}
                  onChange={(event) => setGoalMinutes(Number(event.target.value))}
                  aria-label="Meta semanal em minutos"
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2.5 pl-3.5 pr-12 font-mono-data text-mono-data text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">min</span>
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="font-body-sm text-body-sm text-error">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant/40 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-outline-variant/70 px-4 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary"
            >
              {!isSubmitting && <Check aria-hidden="true" size={16} />}
              {isSubmitting ? 'A guardar...' : editingTrack ? 'Guardar alterações' : 'Criar Frente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}