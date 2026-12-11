"use client";

import { useState, type FormEvent } from "react";
import { Bolt, Check, ChevronDown, Plus, X } from "lucide-react";
import type { ApiProfile, ApiTopic, ApiTrack } from "@/types/api";

interface QuickFocusModalProps {
  isOpen: boolean;
  tracks: ApiTrack[];
  topics: ApiTopic[];
  profile: ApiProfile;
  onClose: () => void;
  onCreateTopic: (trackId: string, title: string, estimatedMinutes: number) => Promise<ApiTopic>;
  onStart: (topicId: string, focusMinutes: number) => Promise<void>;
}

type Preset = "25-5" | "50-10" | "custom";

function initialPreset(profile: ApiProfile): Preset {
  if (profile.pomodoro_focus_minutes === 25 && profile.pomodoro_short_break_minutes === 5) {
    return "25-5";
  }
  if (profile.pomodoro_focus_minutes === 50 && profile.pomodoro_short_break_minutes === 10) {
    return "50-10";
  }
  return "custom";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível iniciar o foco.";
}

export function QuickFocusModal({
  isOpen,
  tracks,
  topics,
  profile,
  onClose,
  onCreateTopic,
  onStart,
}: QuickFocusModalProps) {
  if (!isOpen) return null;

  return (
    <QuickFocusModalContent
      key="quick-focus"
      tracks={tracks}
      topics={topics}
      profile={profile}
      onClose={onClose}
      onCreateTopic={onCreateTopic}
      onStart={onStart}
    />
  );
}

function QuickFocusModalContent({
  tracks,
  topics,
  profile,
  onClose,
  onCreateTopic,
  onStart,
}: Omit<QuickFocusModalProps, "isOpen">) {
  const [trackId, setTrackId] = useState(tracks[0]?.id ?? "");
  const [topicId, setTopicId] = useState(
    topics.find((topic) => topic.track_id === tracks[0]?.id)?.id ?? "",
  );
  const [preset, setPreset] = useState<Preset>(initialPreset(profile));
  const [customFocus, setCustomFocus] = useState(profile.pomodoro_focus_minutes);
  const [customBreak, setCustomBreak] = useState(profile.pomodoro_short_break_minutes);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableTopics = topics.filter((topic) => topic.track_id === trackId);
  const selectedTopic = availableTopics.find((topic) => topic.id === topicId) ?? null;
  const focusMinutes = preset === "25-5" ? 25 : preset === "50-10" ? 50 : customFocus;
  const breakMinutes = preset === "25-5" ? 5 : preset === "50-10" ? 10 : customBreak;
  const estimatedRemaining = selectedTopic
    ? Math.max(0, selectedTopic.estimated_minutes - selectedTopic.actual_focus_minutes)
    : 0;
  const effectiveFocusMinutes =
    estimatedRemaining > 0 ? Math.min(focusMinutes, estimatedRemaining) : focusMinutes;

  const handleTrackChange = (nextTrackId: string) => {
    setTrackId(nextTrackId);
    setTopicId(topics.find((topic) => topic.track_id === nextTrackId)?.id ?? "");
  };

  const handleCreateTopic = async () => {
    if (!trackId || !newTopicTitle.trim()) {
      setError(trackId ? "Indica o nome do tópico." : "Cria ou seleciona uma frente primeiro.");
      return;
    }
    if (preset === "custom" && (!Number.isInteger(customFocus) || customFocus < 5 || customFocus > 180)) {
      setError("O tempo de foco personalizado deve estar entre 5 e 180 minutos.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const created = await onCreateTopic(trackId, newTopicTitle.trim(), focusMinutes);
      setTopicId(created.id);
      setNewTopicTitle("");
      setCreatingTopic(false);
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!topicId) {
      setError("Seleciona um tópico ou cria um novo.");
      return;
    }
    if (
      preset === "custom" &&
      (!Number.isInteger(customFocus) || customFocus < 5 || customFocus > 180)
    ) {
      setError("O tempo de foco personalizado deve estar entre 5 e 180 minutos.");
      return;
    }
    if (
      preset === "custom" &&
      (!Number.isInteger(customBreak) || customBreak < 1 || customBreak > 60)
    ) {
      setError("A pausa personalizada deve estar entre 1 e 60 minutos.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onStart(topicId, focusMinutes);
    } catch (startError) {
      setError(errorMessage(startError));
      setSubmitting(false);
    }
  };

  const presetClass = (selected: boolean) =>
    `flex flex-col items-start rounded-lg border p-3 text-left transition-all ${
      selected
        ? "border-primary-container bg-primary-container/15"
        : "border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container"
    }`;

  return (
    <div
      aria-labelledby="quick-focus-title"
      aria-modal="true"
      role="dialog"
      onClick={() => {
        if (!submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary-container/30 bg-primary-container/15 text-primary">
              <Bolt aria-hidden="true" size={18} />
            </div>
            <div>
              <h2 id="quick-focus-title" className="font-headline-sm text-headline-sm text-on-surface">
                Iniciar Foco Rápido
              </h2>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Começa um Pomodoro agora sem agendar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            disabled={submitting}
            className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5 p-5">
          <div className="space-y-1.5">
            <label htmlFor="quick-focus-track" className="block font-label-md text-label-md text-on-surface-variant">
              Frente de Estudo
            </label>
            <div className="relative">
              <select
                id="quick-focus-track"
                required
                value={trackId}
                disabled={tracks.length === 0 || submitting}
                onChange={(event) => handleTrackChange(event.target.value)}
                className="w-full appearance-none rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 pr-10 font-body-md text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/25 disabled:opacity-60"
              >
                {tracks.length === 0 ? (
                  <option value="">Cria uma frente primeiro</option>
                ) : (
                  tracks.map((track) => (
                    <option key={track.id} value={track.id}>{track.name}</option>
                  ))
                )}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={18} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="quick-focus-topic" className="block font-label-md text-label-md text-on-surface-variant">
                Tópico
              </label>
              <button
                type="button"
                disabled={!trackId || submitting}
                onClick={() => {
                  setError(null);
                  setCreatingTopic((current) => !current);
                }}
                className="inline-flex items-center gap-1 font-label-md text-label-md text-primary transition-colors hover:text-primary-fixed disabled:opacity-50"
              >
                <Plus aria-hidden="true" size={15} />
                Criar tópico rápido
              </button>
            </div>
            {!creatingTopic && (
              <div className="relative">
                <select
                  id="quick-focus-topic"
                  value={topicId}
                  disabled={availableTopics.length === 0 || submitting}
                  onChange={(event) => setTopicId(event.target.value)}
                  className="w-full appearance-none rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 pr-10 font-body-md text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/25 disabled:opacity-60"
                >
                  {availableTopics.length === 0 ? (
                    <option value="">Ainda não há tópicos nesta frente</option>
                  ) : (
                    availableTopics.map((topic) => (
                      <option key={topic.id} value={topic.id}>{topic.title}</option>
                    ))
                  )}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={18} />
              </div>
            )}
            {creatingTopic && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  autoFocus
                  value={newTopicTitle}
                  onChange={(event) => setNewTopicTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void handleCreateTopic();
                    }
                  }}
                  placeholder="Nome do novo tópico..."
                  aria-label="Nome do novo tópico"
                  className="min-w-0 flex-1 rounded-lg border border-primary-container/60 bg-surface-container-lowest px-3 py-2 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/25"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCreateTopic()}
                  className="rounded-lg bg-primary-container px-3 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary disabled:opacity-60"
                >
                  Adicionar
                </button>
                <button
                  type="button"
                  aria-label="Cancelar novo tópico"
                  disabled={submitting}
                  onClick={() => {
                    setCreatingTopic(false);
                    setNewTopicTitle("");
                  }}
                  className="rounded-lg border border-outline-variant/60 p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                >
                  <X aria-hidden="true" size={16} />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-label-md text-label-md text-on-surface-variant">Preset do Pomodoro</span>
              <span className="font-mono-data text-mono-data text-on-surface-variant">
                {effectiveFocusMinutes}m foco · {breakMinutes}m pausa
              </span>
            </div>
            {selectedTopic && (
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                {estimatedRemaining > 0
                  ? `Estimativa restante: ${estimatedRemaining} min. O próximo ciclo respeita esse limite.`
                  : "Estimativa atingida; será usado o tempo do preset."}
              </p>
            )}
            <div aria-label="Preset do Pomodoro" className="grid grid-cols-3 gap-2" role="radiogroup">
              {([
                ["25-5", "25/5", "Clássico"],
                ["50-10", "50/10", "Deep Work"],
                ["custom", "Custom", "Personalizado"],
              ] as const).map(([value, title, caption]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={preset === value}
                  onClick={() => setPreset(value)}
                  className={presetClass(preset === value)}
                >
                  <span className={`font-mono-data text-mono-data font-semibold ${preset === value ? "text-primary" : "text-on-surface"}`}>
                    {title}
                  </span>
                  <span className="mt-0.5 font-label-sm text-label-sm text-on-surface-variant">{caption}</span>
                </button>
              ))}
            </div>
            {preset === "custom" && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="space-y-1">
                  <label htmlFor="custom-focus" className="block font-label-sm text-label-sm text-on-surface-variant">Foco (min)</label>
                  <input
                    id="custom-focus"
                    type="number"
                    min={5}
                    max={180}
                    value={customFocus}
                    onChange={(event) => setCustomFocus(event.target.valueAsNumber)}
                    className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 font-mono-data text-mono-data text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/25"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="custom-break" className="block font-label-sm text-label-sm text-on-surface-variant">Pausa (min)</label>
                  <input
                    id="custom-break"
                    type="number"
                    min={1}
                    max={60}
                    value={customBreak}
                    onChange={(event) => setCustomBreak(event.target.valueAsNumber)}
                    className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 font-mono-data text-mono-data text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/25"
                  />
                </div>
              </div>
            )}
          </div>

          {error && <p role="alert" className="rounded-lg border border-error/30 bg-error-container/20 px-3 py-2 text-sm text-error">{error}</p>}

          <div className="flex items-center justify-end gap-3 border-t border-outline-variant/40 pt-3">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-lg border border-outline-variant/60 px-4 py-2.5 font-body-md text-body-md text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50">
              Cancelar
            </button>
            <button type="submit" disabled={submitting || !topicId || creatingTopic} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-container px-5 py-2.5 font-body-md text-body-md font-semibold text-on-primary-container shadow-sm transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60">
              <Check aria-hidden="true" size={17} />
              {submitting ? "A iniciar..." : "Começar Agora"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
