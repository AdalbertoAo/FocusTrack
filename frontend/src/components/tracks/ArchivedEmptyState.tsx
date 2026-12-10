import { FolderOpen } from 'lucide-react';

interface ArchivedEmptyStateProps {
  title: string;
  description: string;
}

export function ArchivedEmptyState({ title, description }: ArchivedEmptyStateProps) {
  return (
    <section className="mt-6 rounded-xl border border-outline-variant bg-surface-container-low px-6 py-12 text-center">
      <FolderOpen aria-hidden="true" className="mx-auto text-on-surface-variant" size={40} />
      <h2 className="mt-3 font-headline-md text-headline-md text-on-surface">{title}</h2>
      <p className="mt-2 font-body-sm text-body-sm text-on-surface-variant">{description}</p>
    </section>
  );
}
