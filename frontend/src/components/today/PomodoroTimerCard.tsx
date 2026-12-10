"use client";

import { Pause, Play, Square, Timer } from "lucide-react";
import type { ApiPomodoro, ApiTopic } from "@/types/api";

interface PomodoroTimerCardProps {
  pomodoro: ApiPomodoro;
  topic: ApiTopic | null;
  remainingSeconds: number;
  onTogglePause: () => void;
  onFinish: () => void;
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

export function PomodoroTimerCard({
  pomodoro,
  topic,
  remainingSeconds,
  onTogglePause,
  onFinish,
}: PomodoroTimerCardProps) {
  const totalSeconds = pomodoro.planned_focus_minutes * 60;
  const progress = Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100));
  const paused = pomodoro.status === "paused";

  return (
    <section
      aria-label="Pomodoro ativo"
      className="mb-6 flex flex-col gap-4 rounded-xl border border-primary-container/40 bg-surface-container-low p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container/15 text-primary">
          <Timer aria-hidden="true" size={20} />
        </div>
        <div className="min-w-0">
          <p className="font-label-sm text-label-sm text-primary">{paused ? "Foco em pausa" : "Foco ativo"}</p>
          <p className="truncate font-headline-sm text-headline-sm text-on-surface">
            {topic?.title ?? "Pomodoro em andamento"}
          </p>
          {topic && <p className="truncate font-label-sm text-label-sm text-on-surface-variant">{topic.track_name}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:min-w-64 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3">
          <span aria-live="polite" className="min-w-[4.5rem] font-mono-timer text-mono-timer text-on-surface">
            {formatTime(remainingSeconds)}
          </span>
          <div
            role="progressbar"
            aria-label="Progresso do Pomodoro"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high"
          >
            <div className="h-full rounded-full bg-primary-container transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/70 px-3 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high"
          >
            {paused ? <Play aria-hidden="true" size={15} /> : <Pause aria-hidden="true" size={15} />}
            {paused ? "Retomar" : "Pausar"}
          </button>
          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary"
          >
            <Square aria-hidden="true" size={14} />
            Encerrar
          </button>
        </div>
      </div>
    </section>
  );
}
