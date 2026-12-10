import { RequireAuth } from "@/features/auth/RequireAuth";
import { SettingsPage } from "@/features/settings/SettingsPage";

export default function SettingsRoute() {
  return (
    <RequireAuth>
      <SettingsPage />
    </RequireAuth>
  );
}
