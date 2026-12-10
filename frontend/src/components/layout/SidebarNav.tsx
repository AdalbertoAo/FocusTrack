import {
  BarChart3,
  Bolt,
  CalendarDays,
  FolderKanban,
  LogOut,
  Plus,
  Settings,
  Timer,
  type LucideIcon,
} from 'lucide-react';

export type NavRoute = 'hoje' | 'frentes' | 'calendario' | 'metricas' | 'foco' | 'configuracoes';

interface SidebarNavProps {
  activeRoute: NavRoute;
  onNavigate?: (route: NavRoute) => void;
  onNewSession: () => void;
  avatarUrl?: string;
  displayName: string;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: NavRoute; label: string; icon: LucideIcon }[] = [
  { id: 'hoje', label: 'Hoje', icon: CalendarDays },
  { id: 'frentes', label: 'Frentes', icon: FolderKanban },
  { id: 'calendario', label: 'Calendário', icon: CalendarDays },
  { id: 'metricas', label: 'Métricas', icon: BarChart3 },
  { id: 'foco', label: 'Modo Foco', icon: Timer },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

export function SidebarNav({
  activeRoute,
  onNavigate,
  onNewSession,
  avatarUrl,
  displayName,
  onSignOut,
}: SidebarNavProps) {
  return (
    <aside className="hidden lg:block fixed left-0 top-0 h-screen w-60 border-r border-outline-variant bg-surface-container-low z-30">
      <div className="flex flex-col justify-between h-full p-4">
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-8 h-8 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary">
              <Bolt aria-hidden="true" size={20} fill="currentColor" />
            </div>
            <div>
              <div className="text-headline-md font-headline-md text-on-surface leading-tight">
                FocusTrack
              </div>
              <div className="text-label-sm font-label-sm text-on-surface-variant">
                Estudos &amp; Foco
              </div>
            </div>
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={onNewSession}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md font-semibold hover:opacity-90 transition-opacity duration-150"
          >
            <Plus aria-hidden="true" size={20} />
            <span>Nova Sessão</span>
          </button>

          {/* Navigation Links */}
          <nav aria-label="Navegação principal" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate?.(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg font-label-md text-label-md transition-colors duration-150 ${
                    isActive
                      ? 'bg-surface-container-high text-primary font-semibold'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <item.icon aria-hidden="true" size={20} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Profile */}
        <div className="pt-4 border-t border-outline-variant/50">
          <div className="flex items-center gap-2 px-2">
            {avatarUrl ? (
              <img
                alt=""
                src={avatarUrl}
                className="w-7 h-7 rounded-full object-cover border border-outline-variant"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label-sm text-label-sm"
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="flex-1 truncate text-on-surface font-label-sm text-label-sm">
              {displayName}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Terminar sessão"
              title="Terminar sessão"
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            >
              <LogOut aria-hidden="true" size={18} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}