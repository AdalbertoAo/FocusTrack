import { RequireAuth } from "@/features/auth/RequireAuth";
import { TracksPage } from "@/features/tracks/TracksPage";

export default function TracksRoute() {
  return (
    <RequireAuth>
      <TracksPage />
    </RequireAuth>
  );
}
