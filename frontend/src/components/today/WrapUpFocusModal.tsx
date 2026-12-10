"use client";

import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import type { ApiPomodoro, ApiTopic } from "@/types/api";

export type FocusDifficulty = Exclude<ApiTopic["difficulty"], "unset">;

export interface WrapUpData {
  completed: boolean;
  topicDifficulty: FocusDifficulty | null;
  markTopicDone: boolean;
}

interface WrapUpFocusModalProps {
  isOpen: boolean;
  pomodoro: ApiPomodoro;
  topic: ApiTopic | null;
  elapsedSeconds: number;
  onClose: () => void;
  onDiscard: () => Promise<void>;
  onFinish: (data: WrapUpData) => Promise<void>;
}

const DIFFICULTIES: { value: FocusDifficulty; label: string; style: string; dot: string }[] = [
  { value: "easy", label: "Fácil", style: "border-secondary bg-secondary/15 text-secondary", dot: "bg-secondary" },
  { value: "medium", label: "Médio", style: "border-tertiary bg-tertiary/15 text-tertiary", dot: "bg-tertiary" },
  { value: "hard", label: "Difícil", style: "border-error bg-error/15 text-error", dot: "bg-error" },
];

function formatMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m${seconds % 60 ? ` ${seconds % 60}s` : ""}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível encerrar o foco.";
}

export function WrapUpFocusModal({
  isOpen,
  pomodoro,
  topic,
  elapsedSeconds,
  onClose,
  onDiscard,
  onFinish,
}: WrapUpFocusModalProps) {
  if (!isOpen) return null;

  return (
    <WrapUpFocusModalContent
      key={pomodoro.id}
      pomodoro={pomodoro}
      topic={topic}
      elapsedSeconds={elapsedSeconds}
      onClose={onClose}
      onDiscard={onDiscard}
      onFinish={onFinish}
    />
  );
}

function WrapUpFocusModalContent({
  pomodoro,
  topic,
  elapsedSeconds,
  onClose,
  onDiscard,
  onFinish,
}: Omit<WrapUpFocusModalProps, "isOpen">) {
  const [difficulty, setDifficulty] = useState<FocusDifficulty | null>(
    topic?.difficulty && topic.difficulty !== "unset" ? topic.difficulty : null,
  );
  const [markTopicDone, setMarkTopicDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onFinish({
        completed: elapsedSeconds >= pomodoro.planned_focus_minutes * 60,
        topicDifficulty: difficulty,
        markTopicDone,
      });
    } catch (finishError) {
      setError(errorMessage(finishError));
      setSubmitting(false);
    }
  };

  const discard = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onDiscard();
    } catch (discardError) {
      setError(errorMessage(discardError));
      setSubmitting(false);
    }
  };

  return (
    <div
      aria-labelledby="wrapup-focus-title"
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
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-secondary/30 bg-secondary/15 text-secondary">
              <Check aria-hidden="true" size={18} />
            </div>
            <div>
              <h2 id="wrapup-focus-title" className="font-headline-sm text-headline-sm text-on-surface">
                Finalizar / Avaliar Foco
              </h2>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Regista o progresso desta sessão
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

        <form onSubmit={(event) => void submit(event)} className="space-y-5 p-5">
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="font-label-md text-label-md text-on-surface-variant">Resumo da Sessão</span>
              <span className="font-mono-data text-mono-data text-secondary">
                Total: {formatMinutes(elapsedSeconds)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-primary-container" />
                <div className="min-w-0">
                  <p className="truncate font-body-md text-body-md text-on-surface">
                    {topic?.title ?? "Tópico"}
                    <span className="font-mono-data text-mono-data text-secondary">
                      {" "}— {formatMinutes(elapsedSeconds)} focados
                    </span>
                  </p>
                  <p className="truncate font-label-sm text-label-sm text-on-surface-variant">
                    {topic?.track_name ?? "Frente de estudo"}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-secondary/15 px-2 py-0.5 font-label-sm text-label-sm text-secondary">
                {pomodoro.planned_focus_minutes === 50 ? "Deep Work" : "Foco"}
              </span>
            </div>
          </section>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-label-md text-label-md text-on-surface-variant">
              Dificuldade Manual <span className="font-normal text-outline">(opcional)</span>
            </legend>
            <div role="radiogroup" aria-label="Dificuldade da sessão" className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((option) => {
                const selected = difficulty === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDifficulty(selected ? null : option.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 font-body-md text-body-md transition-all ${
                      selected
                        ? `${option.style} font-medium`
                        : "border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${option.dot}`} />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest p-3.5 transition-colors hover:bg-surface-container/60">
            <input
              type="checkbox"
              checked={markTopicDone}
              onChange={(event) => setMarkTopicDone(event.target.checked)}
              className="h-4 w-4 rounded border-outline-variant bg-surface-container-lowest text-secondary focus:ring-secondary/30 focus:ring-offset-0"
            />
            <span className="flex flex-col">
              <span className="font-body-md text-body-md text-on-surface">Marcar tópico como Concluído</span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">
                Atualiza o progresso da frente {topic?.track_name ?? "de estudo"}
              </span>
            </span>
          </label>

          {error && <p role="alert" className="rounded-lg border border-error/30 bg-error-container/20 px-3 py-2 text-sm text-error">{error}</p>}

          <div className="flex items-center justify-end gap-3 border-t border-outline-variant/40 pt-3">
            <button
              type="button"
              onClick={() => void discard()}
              disabled={submitting}
              className="rounded-lg border border-outline-variant/60 px-4 py-2.5 font-body-md text-body-md text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
            >
              Descartar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-container px-5 py-2.5 font-body-md text-body-md font-semibold text-on-primary-container shadow-sm transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check aria-hidden="true" size={18} />
              {submitting ? "A guardar..." : "Salvar e Encerrar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

