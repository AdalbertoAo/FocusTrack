import { CalendarDays, FolderKanban, Timer, type LucideIcon } from 'lucide-react';

interface StepItem {
  number: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accentClasses: string;
  numberColorClass: string;
}

const STEPS: StepItem[] = [
  {
    number: '01',
    title: 'Planeje Frentes e Tópicos',
    description: 'Estruture matérias, metas semanais e prioridades em um só lugar.',
    icon: FolderKanban,
    accentClasses: 'bg-primary-container/15 text-primary',
    numberColorClass: 'text-primary',
  },
  {
    number: '02',
    title: 'Agende com Google Calendar',
    description: 'Sincronização bidirecional para transformar tarefas em blocos reais de tempo.',
    icon: CalendarDays,
    accentClasses: 'bg-secondary/15 text-secondary',
    numberColorClass: 'text-secondary',
  },
  {
    number: '03',
    title: 'Foque com Pomodoro e Descubra Gargalos',
    description: 'Registre sessões de foco e visualize onde seu tempo está sendo investido.',
    icon: Timer,
    accentClasses: 'bg-tertiary/15 text-tertiary',
    numberColorClass: 'text-tertiary',
  },
];

export function FeatureStepsList() {
  return (
    <div className="space-y-3 mb-8">
      {STEPS.map((step) => (
        <div
          key={step.number}
          className="flex items-start gap-4 p-3.5 rounded-lg bg-surface-container border border-outline-variant/40"
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${step.accentClasses}`}
          >
            <step.icon aria-hidden="true" size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className={`font-mono-data text-mono-data ${step.numberColorClass}`}>
                {step.number}
              </span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">{step.title}</h2>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              {step.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}