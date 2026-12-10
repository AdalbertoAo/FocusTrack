import { RequireAuth } from "@/features/auth/RequireAuth";
import { TodayPage } from "@/features/dashboard/TodayPage";

export default function TodayRoute() {
  return (
    <RequireAuth>
      <TodayPage />
    </RequireAuth>
  );
}
