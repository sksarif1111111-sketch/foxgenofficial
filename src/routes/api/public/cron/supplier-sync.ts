import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Managed frequent reseller catalogue reconciliation. */
export const Route = createFileRoute("/api/public/cron/supplier-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { syncSuppliers } = await import("@/lib/reseller.server");
        try {
          const result = await syncSuppliers("auto");
          // What this check just changed is announced in the bot straight away, after the reply is sent.
          const { runBotAlertJobs } = await import("@/lib/bot-alerts.server");
          const { scheduleRequestWork } = await import("@/lib/request-work.server");
          await scheduleRequestWork("bot-alert-sender", () => runBotAlertJobs());
          return Response.json({ ok: true, suppliers: result.suppliers.map((s) => ({ id: s.id, ok: s.ok, total: s.total })) });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Sync failed" }, { status: 502 });
        }
      },
    },
  },
});
