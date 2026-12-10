import { RequireAuth } from "@/features/auth/RequireAuth";
import { CalendarPage } from "@/features/calendar/CalendarPage";

export default function CalendarRoute() {
  return (
    <RequireAuth>
      <CalendarPage />
    </RequireAuth>
  );
}
