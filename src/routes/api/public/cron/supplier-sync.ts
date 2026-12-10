import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Managed 15-minute reseller catalogue reconciliation. */
export const Route = createFileRoute("/api/public/cron/supplier-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { syncSuppliers } = await import("@/lib/reseller.server");
        try {
          const result = await syncSuppliers("auto");
          return Response.json({ ok: true, suppliers: result.suppliers.map((s) => ({ id: s.id, ok: s.ok, total: s.total })) });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Sync failed" }, { status: 502 });
        }
      },
    },
  },
});
