import { Zap } from 'lucide-react';

export function AuthHeader() {
  return (
    <header className="flex flex-col items-center text-center mb-8 md:mb-10">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-primary-container/15 border border-primary/30 flex items-center justify-center text-primary">
          <Zap aria-hidden="true" size={22} />
        </div>
        <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
          FocusTrack
        </span>
      </div>
      <p className="font-label-md text-label-md text-on-surface-variant">
        Estudos &amp; Foco de Alta Precisão
      </p>
    </header>
  );
}