import { RequireAuth } from "@/features/auth/RequireAuth";
import { MetricsPage } from "@/features/metrics/MetricsPage";

export default function MetricsRoute() {
  return (
    <RequireAuth>
      <MetricsPage />
    </RequireAuth>
  );
}
