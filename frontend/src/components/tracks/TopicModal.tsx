import { useState, type FormEvent } from "react";
import { Check, ChevronDown, Link2, NotebookTabs, X } from "lucide-react";
import type { ApiTopic } from "@/types/api";
import type { StudyTrack } from "./TrackCard";

export type TopicDifficulty = ApiTopic["difficulty"];
export type TopicStatus = ApiTopic["status"];

export interface TopicFormData {
  trackId: string;
  title: string;
  sourceUrl: string;
  estimatedMinutes: number;
  difficulty: TopicDifficulty;
  status: TopicStatus;
}

interface TopicModalProps {
  isOpen: boolean;
  onClose: () => void;
  tracks: StudyTrack[];
  editingTopic?: ApiTopic | null;
  initialTrackId?: string | null;
  pomodoroFocusMinutes: number;
  onSaveTopic: (data: TopicFormData) => Promise<void>;
}

const DIFFICULTIES: { value: TopicDifficulty; label: string }[] = [
  { value: "unset", label: "Não avaliado" },
  { value: "easy", label: "Fácil" },
  { value: "medium", label: "Médio" },
  { value: "hard", label: "Difícil" },
];

const STATUSES: { value: TopicStatus; label: string }[] = [
  { value: "todo", label: "A estudar" },
  { value: "in_progress", label: "Em andamento" },
  { value: "done", label: "Concluído" },
];

const DIFFICULTY_STYLES: Record<TopicDifficulty, string> = {
  unset: "border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant",
  easy: "border-secondary/50 bg-secondary/15 text-secondary",
  medium: "border-primary/50 bg-primary-container/20 text-primary",
  hard: "border-tertiary/50 bg-tertiary/15 text-tertiary",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível guardar o tópico.";
}

export function TopicModal({
  isOpen,
  onClose,
  tracks,
  editingTopic,
  initialTrackId,
  pomodoroFocusMinutes,
  onSaveTopic,
}: TopicModalProps) {
  if (!isOpen) return null;

  return (
    <TopicModalContent
      key={editingTopic?.id ?? `new-${initialTrackId ?? "any"}`}
      onClose={onClose}
      tracks={tracks}
      editingTopic={editingTopic}
      initialTrackId={initialTrackId}
      pomodoroFocusMinutes={pomodoroFocusMinutes}
      onSaveTopic={onSaveTopic}
    />
  );
}

function TopicModalContent({
  onClose,
  tracks,
  editingTopic,
  initialTrackId,
  pomodoroFocusMinutes,
  onSaveTopic,
}: Omit<TopicModalProps, "isOpen">) {
  const [trackId, setTrackId] = useState(
    editingTopic?.track_id ?? initialTrackId ?? tracks[0]?.id ?? "",
  );
  const [title, setTitle] = useState(editingTopic?.title ?? "");
  const [sourceUrl, setSourceUrl] = useState(editingTopic?.source_url ?? "");
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    editingTopic?.estimated_minutes ?? Math.max(1, pomodoroFocusMinutes),
  );
  const [difficulty, setDifficulty] = useState<TopicDifficulty>(
    editingTopic?.difficulty ?? "unset",
  );
  const [status, setStatus] = useState<TopicStatus>(editingTopic?.status ?? "todo");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeFocusMinutes = Math.max(1, pomodoroFocusMinutes);
  const hours = Math.floor(estimatedMinutes / 60);
  const minutes = estimatedMinutes % 60;
  const pomodoros = Math.ceil(estimatedMinutes / safeFocusMinutes);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trackId) {
      setError("Seleciona uma frente de estudo.");
      return;
    }
    if (!title.trim()) {
      setError("Indica um título para o tópico.");
      return;
    }
    if (!Number.isInteger(estimatedMinutes) || estimatedMinutes <= 0) {
      setError("O tempo estimado deve ser superior a zero.");
      return;
    }
    if (sourceUrl.trim()) {
      try {
        const url = new URL(sourceUrl.trim());
        if (!["http:", "https:", "tg:"].includes(url.protocol)) {
          setError("Usa um link HTTP, HTTPS ou Telegram.");
          return;
        }
      } catch {
        setError("Indica um URL válido.");
        return;
      }
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSaveTopic({
        trackId,
        title: title.trim(),
        sourceUrl: sourceUrl.trim(),
        estimatedMinutes,
        difficulty,
        status,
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
      aria-labelledby="topic-modal-title"
      aria-modal="true"
      role="dialog"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <NotebookTabs aria-hidden="true" className="text-secondary" size={20} />
            <h2 id="topic-modal-title" className="font-headline-sm text-headline-sm text-on-surface">
              {editingTopic ? "Editar Tópico" : "Criar Tópico"}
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label htmlFor="topic-track" className="block font-label-md text-label-md text-on-surface-variant">
              Frente de Estudo
            </label>
            <div className="relative">
              <select
                id="topic-track"
                required
                value={trackId}
                onChange={(event) => setTrackId(event.target.value)}
                disabled={tracks.length === 0 || isSubmitting}
                className="w-full appearance-none rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 pr-10 font-body-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-60"
              >
                {tracks.length === 0 ? (
                  <option value="">Cria uma frente primeiro</option>
                ) : (
                  tracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.title}{track.archived ? " (Arquivada)" : ""}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
                size={18}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="topic-title" className="block font-label-md text-label-md text-on-surface-variant">
              Título
            </label>
            <input
              id="topic-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex: Revisar capítulo 4, resolver exercícios..."
              className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="topic-link" className="block font-label-md text-label-md text-on-surface-variant">
              Fonte / Link opcional <span className="font-normal text-outline">(URL do Telegram, GitHub)</span>
            </label>
            <div className="relative">
              <Link2
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
                size={16}
              />
              <input
                id="topic-link"
                type="text"
                inputMode="url"
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://github.com/..."
                className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2.5 pl-9 pr-3.5 font-mono-data text-mono-data text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-label-md text-label-md text-on-surface-variant">
              Tempo Estimado <span className="font-normal text-outline">(horas/min ou pomodoros)</span>
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={hours}
                  aria-label="Tempo estimado em horas"
                  onChange={(event) => {
                    const nextHours = Math.max(0, Number(event.target.value) || 0);
                    setEstimatedMinutes(nextHours * 60 + minutes);
                  }}
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2 pl-3 pr-9 font-mono-data text-mono-data text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">h</span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={minutes}
                  aria-label="Tempo estimado em minutos"
                  onChange={(event) => {
                    const nextMinutes = Math.min(59, Math.max(0, Number(event.target.value) || 0));
                    setEstimatedMinutes(hours * 60 + nextMinutes);
                  }}
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2 pl-3 pr-10 font-mono-data text-mono-data text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">min</span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={240}
                  step={1}
                  value={pomodoros}
                  aria-label="Tempo estimado em Pomodoros"
                  onChange={(event) => {
                    const count = Math.max(1, Number(event.target.value) || 1);
                    setEstimatedMinutes(count * safeFocusMinutes);
                  }}
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest py-2 pl-3 pr-11 font-mono-data text-mono-data text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">poms</span>
              </div>
            </div>
            <p className="font-label-sm text-label-sm text-on-surface-variant">
              1 Pomodoro equivale a {safeFocusMinutes} min de foco. Os campos são sincronizados.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block font-label-md text-label-md text-on-surface-variant">Dificuldade Manual</span>
            <div aria-label="Dificuldade Manual" className="flex flex-wrap gap-2" role="group">
              {DIFFICULTIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={difficulty === item.value}
                  onClick={() => setDifficulty(item.value)}
                  className={`rounded-full border px-3 py-1.5 font-label-md text-label-md transition-all ${
                    difficulty === item.value
                      ? `${DIFFICULTY_STYLES[item.value]} font-semibold`
                      : "border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-label-md text-label-md text-on-surface-variant">Status</span>
            <div aria-label="Status do Tópico" className="grid grid-cols-3 gap-2" role="group">
              {STATUSES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={status === item.value}
                  onClick={() => setStatus(item.value)}
                  className={`rounded-lg border px-2.5 py-2 text-center font-label-md text-label-md transition-all ${
                    status === item.value
                      ? "border-primary/50 bg-primary-container/20 font-semibold text-primary"
                      : "border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p role="alert" className="font-body-sm text-body-sm text-error">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant/40 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-outline-variant/70 px-4 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || tracks.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary disabled:opacity-50"
            >
              {!isSubmitting && <Check aria-hidden="true" size={16} />}
              {isSubmitting ? "A guardar..." : editingTopic ? "Salvar Tópico" : "Criar Tópico"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
