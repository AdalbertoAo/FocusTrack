import { Zap } from 'lucide-react';

export function AuthHeader() {
  return (
    <header className="mb-12 flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/15 text-[#a5a6ff]">
        <Zap aria-hidden="true" size={22} />
      </div>
      <div className="flex flex-col">
        <span className="text-[19px] font-semibold leading-tight tracking-tight text-[#e5e7eb]">
          FocusTrack
        </span>
        <span className="text-xs font-medium text-[#a3a8b7]">Estudos &amp; Foco</span>
      </div>
    </header>
  );
}
