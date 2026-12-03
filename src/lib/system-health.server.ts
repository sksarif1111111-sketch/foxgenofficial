import { db } from "./hub.server";
import { crmSyncStatus } from "./shop-crm.server";

/** Backend health for the Admin: queues, last syncs, job runs and configuration flags (no secrets, no customer data). */
export async function systemHealth() {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [crm, jobsFailed, jobsBlocked, webhookErrors, cron, buckets] = await Promise.all([
    crmSyncStatus(),
    db.from("shop_delivery_jobs").select("id", { head: true, count: "exact" }).eq("status", "failed").gte("attempts", 5),
    db.from("shop_delivery_jobs").select("id", { head: true, count: "exact" }).in("status", ["blocked", "rate_limited"]),
    db.from("bot_error_logs").select("id", { head: true, count: "exact" }).gte("created_at", since),
    db.from("cron_runs").select("job_name,last_started_at,last_finished_at,last_ok,last_error,run_count,error_count").order("job_name"),
    db.storage.listBuckets(),
  ]);
  return {
    crm,
    deliveryJobsFailed: jobsFailed.count ?? 0,
    deliveryJobsBlockedOrRateLimited: jobsBlocked.count ?? 0,
    webhookErrors24h: webhookErrors.count ?? 0,
    cronRuns: cron.data ?? [],
    emailReady: Boolean(process.env["LOVABLE_API_KEY"]),
    paymentProofBucket: Boolean(buckets.data?.some(b => b.id === "payment-proofs" && !b.public)),
    secrets: {
      telegramBot: Boolean(process.env["TELEGRAM_BOT_TOKEN"]),
      crmPush: Boolean(process.env["FOXGEN_CRM_API_KEY"]),
      crmActions: Boolean(process.env["SHOP_CRM_ACTION_KEY"]),
      cron: Boolean(process.env["LOVABLE_CRON_SECRET"]),
    },
  };
}
