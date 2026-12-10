import { RequireAuth } from "@/features/auth/RequireAuth";
import { FocusPage } from "@/features/focus/FocusPage";

export default function FocusRoute() {
  return (
    <RequireAuth>
      <FocusPage />
    </RequireAuth>
  );
}
