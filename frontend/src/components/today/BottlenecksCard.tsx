import { TriangleAlert } from 'lucide-react';

export interface BottleneckTopic {
  id: string;
  title: string;
  contextLabel: string;
  overrunBadge: string;
}

interface BottlenecksCardProps {
  items: BottleneckTopic[];
  onScheduleReview: (item: BottleneckTopic) => void;
}

export function BottlenecksCard({ items, onScheduleReview }: BottlenecksCardProps) {
  return (
    <div className="space-y-3 rounded-xl border border-outline-variant/60 bg-surface-container-low p-4 sm:space-y-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline-sm text-headline-sm text-on-surface">
          Onde Apertar (Dificuldades)
        </h2>
        <TriangleAlert aria-hidden="true" className="shrink-0 text-tertiary" size={20} />
      </div>

      <div className="divide-y divide-outline-variant/50">
        {items.length === 0 ? (
          <p className="py-2 font-body-sm text-body-sm text-on-surface-variant">
            Ainda não há tópicos difíceis para rever.
          </p>
        ) : items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="h-2 w-2 shrink-0 rounded-full bg-error" />
              <div className="min-w-0">
                <p className="font-body-md text-body-md font-medium text-on-surface">
                  {item.title}
                </p>
                <p className="font-label-sm text-label-sm text-on-surface-variant">
                  {item.contextLabel}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-error-container/40 px-2 py-0.5 font-label-sm text-label-sm text-error">
                {item.overrunBadge}
              </span>
              <button
                type="button"
                onClick={() => onScheduleReview(item)}
                className="hidden rounded-lg border border-outline-variant px-3 py-1.5 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high sm:inline-flex"
              >
                Agendar revisão
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}