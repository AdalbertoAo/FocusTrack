import { BarChart3, CalendarDays, FolderKanban, Plus, Settings, Timer } from 'lucide-react';
import { NavRoute } from './SidebarNav';

interface MobileBottomNavProps {
  activeRoute: NavRoute;
  onNavigate?: (route: NavRoute) => void;
  onNewSession: () => void;
}

export function MobileBottomNav({
  activeRoute,
  onNavigate,
  onNewSession,
}: MobileBottomNavProps) {
  const navBtnClass = (route: NavRoute) =>
    `flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-center ${
      activeRoute === route ? 'text-primary font-semibold' : 'text-on-surface-variant'
    }`;

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-outline-variant bg-surface-container-low px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="mx-auto grid min-h-14 w-full max-w-md grid-cols-7 items-center">
        <button
          type="button"
          aria-current={activeRoute === 'hoje' ? 'page' : undefined}
          onClick={() => onNavigate?.('hoje')}
          className={navBtnClass('hoje')}
        >
          <CalendarDays aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Hoje</span>
        </button>

        <button
          type="button"
          aria-current={activeRoute === 'frentes' ? 'page' : undefined}
          onClick={() => onNavigate?.('frentes')}
          className={navBtnClass('frentes')}
        >
          <FolderKanban aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Frentes</span>
        </button>

        <button
          type="button"
          aria-current={activeRoute === 'metricas' ? 'page' : undefined}
          onClick={() => onNavigate?.('metricas')}
          className={navBtnClass('metricas')}
        >
          <BarChart3 aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Métricas</span>
        </button>

        <button
          type="button"
          onClick={onNewSession}
          aria-label="Nova sessão de estudo"
          className="mx-auto -mt-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary-container text-on-primary-container shadow-lg"
        >
          <Plus aria-hidden="true" size={24} />
        </button>

        <button
          type="button"
          aria-current={activeRoute === 'calendario' ? 'page' : undefined}
          onClick={() => onNavigate?.('calendario')}
          className={navBtnClass('calendario')}
        >
          <CalendarDays aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Calendário</span>
        </button>

        <button
          type="button"
          aria-current={activeRoute === 'foco' ? 'page' : undefined}
          onClick={() => onNavigate?.('foco')}
          aria-label="Modo Foco"
          className={navBtnClass('foco')}
        >
          <Timer aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Modo Foco</span>
        </button>

        <button
          type="button"
          aria-current={activeRoute === 'configuracoes' ? 'page' : undefined}
          onClick={() => onNavigate?.('configuracoes')}
          className={navBtnClass('configuracoes')}
        >
          <Settings aria-hidden="true" size={18} />
          <span className="font-label-sm text-[9px] leading-3 tracking-tight">Definições</span>
        </button>
      </div>
    </nav>
  );
}