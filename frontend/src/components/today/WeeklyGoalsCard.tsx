export interface WeeklyGoal {
  id: string;
  title: string;
  progressText: string;
  percentage: number;
  remainingText: string;
  accent: 'secondary' | 'primary';
}

interface WeeklyGoalsCardProps {
  weekLabel: string;
  goals: WeeklyGoal[];
}

export function WeeklyGoalsCard({ weekLabel, goals }: WeeklyGoalsCardProps) {
  return (
    <div className="space-y-4 rounded-xl border border-outline-variant/60 bg-surface-container-low p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-headline-sm text-headline-sm text-on-surface">Metas Semanais</h2>
        <span className="font-mono-data text-mono-data text-primary">{weekLabel}</span>
      </div>

      <div className="space-y-4">
        {goals.length === 0 ? (
          <p className="text-body-sm text-body-sm text-on-surface-variant">
            Ainda não há metas semanais definidas.
          </p>
        ) : goals.map((goal) => {
          const isSecondary = goal.accent === 'secondary';
          const bgFill = isSecondary ? 'bg-secondary' : 'bg-primary-container';

          return (
            <div
              key={goal.id}
              className="space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-body-md text-body-md font-medium text-on-surface">
                  {goal.title}
                </span>
                <span className="shrink-0 font-mono-data text-mono-data text-on-surface-variant">
                  {goal.progressText}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className={`h-full rounded-full ${bgFill}`}
                  style={{ width: `${goal.percentage}%` }}
                />
              </div>

              <div className="hidden justify-between font-label-sm text-label-sm text-on-surface-variant sm:flex">
                <span>{Math.round(goal.percentage)}% concluído</span>
                <span>{goal.remainingText}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}