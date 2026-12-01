import { db } from "./hub.server";

/** Run a scheduled job and record its last run, result and short error in cron_runs. */
export async function recordCronRun<T>(jobName: string, run: () => Promise<T>): Promise<T> {
  const startedAt = new Date().toISOString();
  const prior = await db.from("cron_runs").select("run_count,error_count").eq("job_name", jobName).maybeSingle();
  const counts = { run_count: Number(prior.data?.run_count ?? 0) + 1, error_count: Number(prior.data?.error_count ?? 0) };
  try {
    const result = await run();
    const ok = !(result && typeof result === "object" && (result as { ok?: unknown }).ok === false);
    await db.from("cron_runs").upsert({ job_name: jobName, last_started_at: startedAt, last_finished_at: new Date().toISOString(), last_ok: ok, last_error: ok ? null : "job_reported_failure", last_result: summarize(result), ...counts, error_count: counts.error_count + (ok ? 0 : 1), updated_at: new Date().toISOString() });
    return result;
  } catch (error) {
    // Short message only: never store provider bodies, customer data or credentials.
    const message = (error instanceof Error ? error.message : "job_failed").slice(0, 200);
    await db.from("cron_runs").upsert({ job_name: jobName, last_started_at: startedAt, last_finished_at: new Date().toISOString(), last_ok: false, last_error: message, last_result: null, ...counts, error_count: counts.error_count + 1, updated_at: new Date().toISOString() });
    throw error;
  }
}

function summarize(result: unknown): import("@/integrations/supabase/types").Json {
  if (!result || typeof result !== "object") return null;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(result as Record<string, unknown>)) if (v === null || ["string", "number", "boolean"].includes(typeof v)) out[k] = v as string | number | boolean | null;
  return out;
}
