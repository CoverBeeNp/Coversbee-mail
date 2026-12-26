import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/requireUser";
import { createServiceClient } from "@/lib/supabase/server";
import { StaffNav } from "./StaffNav";

// The Zoho-connection banner below reads live system_status on every
// request. Without this, `next build` would statically pre-render this
// layout once at build time and the banner would never reflect later state
// changes.
export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  // The same check the page makes, so it costs no extra trip.
  const user = await getCurrentUser();

  return (
    <div className="flex min-h-screen flex-col md:flex-row print:block">
      <StaffNav email={user?.email ?? null} />
      <div className="min-w-0 flex-1">
        <Suspense fallback={null}>
          <ZohoBanner />
        </Suspense>
        <main>{children}</main>
      </div>
    </div>
  );
}

// Loads on its own, so the page never waits for it.
async function ZohoBanner() {
  const { data: status } = await createServiceClient()
    .from("system_status")
    .select("zoho_connected, last_error")
    .single();
  if (!status || status.zoho_connected) return null;
  return (
    <div className="bg-negative px-4 py-2 text-center text-sm font-medium text-white print:hidden">
      Email sending is broken — reconnect Zoho.
      {status.last_error ? ` (${status.last_error})` : ""}
    </div>
  );
}
