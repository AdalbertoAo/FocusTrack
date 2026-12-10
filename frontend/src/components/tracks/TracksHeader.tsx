import { ListPlus, Plus } from 'lucide-react';

export type TrackFilter = 'active' | 'archived';

interface TracksHeaderProps {
  filter: TrackFilter;
  onFilterChange: (filter: TrackFilter) => void;
  onOpenModal: () => void;
  onOpenTopicModal: () => void;
  canCreateTopic: boolean;
}

export function TracksHeader({
  filter,
  onFilterChange,
  onOpenModal,
  onOpenTopicModal,
  canCreateTopic,
}: TracksHeaderProps) {
  return (
    <header className="sticky top-0 z-20 -mx-4 flex flex-col gap-3 border-b border-outline-variant/60 bg-surface-container-lowest/95 px-4 pt-4 pb-3 backdrop-blur-md sm:static sm:mx-0 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:bg-transparent sm:px-0 sm:pt-0 sm:pb-6 sm:backdrop-blur-none">
      <div className="flex min-w-0 items-center justify-between gap-3 sm:block">
        <div className="min-w-0">
          <h1 className="font-headline-lg-mobile text-2xl leading-8 tracking-tight text-on-surface sm:font-headline-lg sm:text-headline-lg">
            Frentes de Estudo
          </h1>
          <p className="mt-1 hidden font-body-sm text-body-sm text-on-surface-variant sm:block">
          Gerencie suas matérias, projetos práticos e metas semanais de foco.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModal}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-container px-3 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary sm:hidden"
        >
          <Plus aria-hidden="true" size={18} />
          <span>Nova Frente</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div
          aria-label="Filtro de frentes"
          role="tablist"
          className="grid w-full grid-cols-2 rounded-lg border border-outline-variant bg-surface-container-low p-1 sm:inline-flex sm:w-auto sm:items-center"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'active'}
            onClick={() => onFilterChange('active')}
            className={`rounded-md px-3 py-1.5 text-center font-label-md text-label-md transition-colors duration-150 ${
              filter === 'active'
                ? 'bg-surface-container-high text-on-surface'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Ativas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'archived'}
            onClick={() => onFilterChange('archived')}
            className={`rounded-md px-3 py-1.5 text-center font-label-md text-label-md transition-colors duration-150 ${
              filter === 'archived'
                ? 'bg-surface-container-high text-on-surface'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Arquivadas
          </button>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={onOpenTopicModal}
            disabled={!canCreateTopic}
            className="inline-flex items-center gap-2 rounded-lg border border-outline-variant/70 px-4 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ListPlus aria-hidden="true" size={18} />
            <span>Novo Tópico</span>
          </button>
          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary"
          >
            <Plus aria-hidden="true" size={20} />
            <span>Nova Frente</span>
          </button>
        </div>
      </div>
    </header>
  );
}