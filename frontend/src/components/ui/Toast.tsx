import { CircleCheck } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-surface-container-high border border-outline-variant text-on-surface font-body-sm text-body-sm shadow-xl">
      <CircleCheck aria-hidden="true" className="text-secondary" size={20} />
      <span>{message}</span>
    </div>
  );
}