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
          // Kept alive after the reply, so the scheduler's short wait cannot cut sending off.
          const { scheduleRequestWork } = await import("@/lib/request-work.server");
          await scheduleRequestWork("bot-alert-sender", () => recordCronRun("bot-alert-sender", runBotAlertJobs));
          return Response.json({ ...(await recordCronRun("broadcast-sender", runBroadcastJobs)), alerts: "started" });
        } catch {
          return Response.json({ ok: false, error: "BROADCAST_JOBS_UNAVAILABLE" }, { status: 503 });
        }
      },
    },
  },
});
