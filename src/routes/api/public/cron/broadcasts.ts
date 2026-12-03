import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/cron/broadcasts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        try {
          const { runBroadcastJobs } = await import("@/lib/broadcasts.server");
          const { recordCronRun } = await import("@/lib/cron-runs.server");
          const { runBotAlertJobs } = await import("@/lib/bot-alerts.server");
          // Announcements and product notices are sent first and are not tied to promotion caps.
          const alerts = await recordCronRun("bot-alert-sender", runBotAlertJobs).catch(() => null);
          return Response.json({ ...(await recordCronRun("broadcast-sender", runBroadcastJobs)), alerts });
        } catch {
          return Response.json({ ok: false, error: "BROADCAST_JOBS_UNAVAILABLE" }, { status: 503 });
        }
      },
    },
  },
});
