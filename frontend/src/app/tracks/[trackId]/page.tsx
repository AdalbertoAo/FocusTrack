import { Suspense, use } from "react";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { TrackDetailPage } from "@/features/tracks/TrackDetailPage";

function TrackDetailsContent({ params }: { params: Promise<{ trackId: string }> }) {
  const { trackId } = use(params);
  return (
    <RequireAuth>
      <TrackDetailPage trackId={trackId} />
    </RequireAuth>
  );
}

export default function TrackDetailsRoute({
  params,
}: {
  params: Promise<{ trackId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-surface-container-lowest text-on-surface-variant">
          A carregar a frente...
        </main>
      }
    >
      <TrackDetailsContent params={params} />
    </Suspense>
  );
}
