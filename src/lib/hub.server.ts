import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const db = supabaseAdmin;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";

function block(len: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function makeLicenseKey() {
  return `FOXGEN-${block(3)}-${block(3)}`;
}

export function makeReferralCode() {
  return `FOXGEN-${block(5)}`;
}

let settingsCache: { at: number; value: Record<string, string> } | null = null;
/** Cache completed values only: Worker promises belong to the request that creates them. */
export async function getSettings(): Promise<Record<string, string>> {
  if (settingsCache && Date.now() - settingsCache.at < 60_000) return settingsCache.value;
  const generation = settingsGeneration;
  const { data, error } = await db.from("app_settings").select("key, value");
  const out: Record<string, string> = {};
  for (const row of data ?? []) out[row.key] = row.value ?? "";
  if (!error && generation === settingsGeneration) settingsCache = { at: Date.now(), value: out };
  return out;
}
let settingsGeneration = 0;
export function clearSettingsCache() { settingsCache = null; settingsGeneration++; }

/** Telegram members plus website accounts; a website account already linked to Telegram counts once. Null when unreadable. */
export async function totalMemberCount(): Promise<number | null> {
  const [bot, web] = await Promise.all([
    db.from("profiles").select("id", { count: "exact", head: true }),
    db.from("shop_customer_accounts").select("user_id", { count: "exact", head: true }).is("linked_telegram_user_id", null),
  ]);
  if (bot.error || web.error) return null;
  return (bot.count ?? 0) + (web.count ?? 0);
}

let memberCache: { at: number; value: number } | null = null;
/** Total member count, cached for 5 minutes (display only). */
export async function cachedMemberCount(): Promise<number | null> {
  if (memberCache && Date.now() - memberCache.at < 300_000) return memberCache.value;
  const value = await totalMemberCount();
  if (value === null) return memberCache?.value ?? null;
  memberCache = { at: Date.now(), value };
  return memberCache.value;
}

export async function setSetting(key: string, value: string) {
  await db.from("app_settings").upsert({ key, value, updated_at: new Date().toISOString() });
  clearSettingsCache();
}

export function botToken(): string {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  return token;
}

export async function tg<T = unknown>(method: string, payload: Record<string, unknown> = {}, timeoutMs?: number) {
  const res = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
  const json = (await res.json()) as { ok: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } };
  return json;
}

export function normalizeTelegramChat(raw: string): string {
  const value = raw.trim().replace(/^https?:\/\/(?:www\.)?t\.me\//i, "").replace(/^@/, "").split(/[/?#]/)[0] ?? "";
  if (!value) return "";
  return /^-?\d+$/.test(value) ? value : `@${value.toLowerCase()}`;
}

/** Records a technical failure for the admin debug page. Users never see these strings. */
export async function logBotError(
  category: string,
  message: string,
  telegramUserId?: number | null,
  context?: string | null,
) {
  try {
    const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: duplicate } = await db
      .from("bot_error_logs")
      .select("id")
      .eq("category", category)
      .eq("message", message.slice(0, 1000))
      .gte("created_at", cutoff)
      .limit(1)
      .maybeSingle();
    if (duplicate) return;
    await db.from("bot_error_logs").insert({
      category,
      message: message.slice(0, 1000),
      telegram_user_id: telegramUserId ?? null,
      context: context ? context.slice(0, 1000) : null,
    });
  } catch {
    // logging must never break the bot
  }
}

/** Platform-wide activity trail shown in the admin Activity page. */
export async function logActivity(
  module: string,
  action: string,
  status: "success" | "warning" | "error" | "info" = "info",
  details?: string | null,
  userId?: string | null,
  actor?: string | null,
) {
  try {
    await db.from("activity_logs").insert({
      module,
      action,
      status,
      details: details ? details.slice(0, 1000) : null,
      user_id: userId ?? null,
      actor: actor ?? "admin",
    });
  } catch {
    // logging must never break a request
  }
}

/** Short-lived lock so rapid double taps cannot run the same action twice. */
export async function acquireLock(key: string, ttlMs = 15000): Promise<boolean> {
  const cutoff = new Date(Date.now() - ttlMs).toISOString();
  await db.from("bot_action_locks").delete().lt("created_at", cutoff);
  const { error } = await db.from("bot_action_locks").insert({ lock_key: key });
  return !error;
}

export async function releaseLock(key: string) {
  await db.from("bot_action_locks").delete().eq("lock_key", key);
}

export async function webhookSecret(): Promise<string> {
  const data = new TextEncoder().encode(`foxgen-webhook:${botToken()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export type Profile = {
  id: string;
  member_number: number | null;
  telegram_user_id: number;
  telegram_username: string | null;
  first_name: string | null;
  last_name: string | null;
  referral_code: string;
  referred_by: string | null;
  status: string;
  web_token: string;
  credits_available: number;
  credits_earned: number;
  credits_spent: number;
  created_at: string;
  language_code?: string | null;
  country_code?: string | null;
  display_currency?: 'INR' | 'USD' | null;
};

export async function profileByTelegramId(tgId: number) {
  const { data } = await db.from("profiles").select("*").eq("telegram_user_id", tgId).maybeSingle();
  return (data ?? null) as Profile | null;
}

export async function profileByToken(token: string) {
  if (!token || token.length < 10) return null;
  const { data } = await db.from("profiles").select("*").eq("web_token", token).maybeSingle();
  return (data ?? null) as Profile | null;
}

/** Creates the profile and awards an eligible referral on the first bot start. */
export async function ensureProfile(
  tgUser: { id: number; username?: string; first_name?: string; last_name?: string; language_code?: string },
  startPayload?: string,
  /** Profile already read for this request (null = no profile yet); saves one read on /start. */
  known?: Profile | null,
): Promise<{ profile: Profile; created: boolean }> {
  const existing = known === undefined ? await profileByTelegramId(tgUser.id) : known;
  if (existing) {
    const nextProfile = {
      telegram_username: tgUser.username ?? null,
      first_name: tgUser.first_name ?? null,
      last_name: tgUser.last_name ?? null,
      language_code: tgUser.language_code ?? null,
      updated_at: new Date().toISOString(),
    };
    const profileChanged =
      existing.telegram_username !== nextProfile.telegram_username ||
      existing.first_name !== nextProfile.first_name ||
      existing.last_name !== nextProfile.last_name ||
      (existing.language_code ?? null) !== nextProfile.language_code;
    if (profileChanged) {
      await db.from("profiles").update(nextProfile).eq("id", existing.id);
      existing.telegram_username = nextProfile.telegram_username;
      existing.first_name = nextProfile.first_name;
      existing.last_name = nextProfile.last_name;
      existing.language_code = nextProfile.language_code;
    }
    const attemptedCode = startPayload?.trim().toUpperCase();
    if (attemptedCode && attemptedCode !== existing.referral_code) {
      const { data: attemptedReferrer } = await db
        .from("profiles")
        .select("id")
        .eq("referral_code", attemptedCode)
        .maybeSingle();
      if (attemptedReferrer) {
        await db.from("fraud_flags").insert({
          user_id: existing.id,
          reason: attemptedReferrer.id === existing.id ? "self_referral_attempt" : "existing_user_referral_attempt",
          details: "An existing Telegram account attempted to enter through a referral link. The original referrer was not changed.",
        });
      }
    }
    if (await reconcileReferralCredits(existing.id)) {
      const refreshed = await profileByTelegramId(existing.telegram_user_id);
      if (refreshed) return { profile: refreshed, created: false };
    }
    return { profile: existing, created: false };
  }

  let referrer: Profile | null = null;
  if (startPayload) {
    const { data } = await db
      .from("profiles")
      .select("*")
      .eq("referral_code", startPayload.trim().toUpperCase())
      .eq("status", "active")
      .maybeSingle();
    referrer = (data ?? null) as Profile | null;
  }

  let profile: Profile | null = null;
  for (let i = 0; i < 6 && !profile; i++) {
    const { data } = await db
      .from("profiles")
      .insert({
        telegram_user_id: tgUser.id,
        telegram_username: tgUser.username ?? null,
        first_name: tgUser.first_name ?? null,
        last_name: tgUser.last_name ?? null,
        language_code: tgUser.language_code ?? null,
        referral_code: makeReferralCode(),
        referred_by: referrer?.id ?? null,
        status: "pending",
      })
      .select("*")
      .maybeSingle();
    profile = (data ?? null) as Profile | null;
  }
  if (!profile) throw new Error("Could not create profile");

  if (referrer && referrer.id !== profile.id) {
    const { error: referralError } = await db
      .from("referrals")
      .insert({ referrer_id: referrer.id, referred_user_id: profile.id });
    if (referralError) {
      await logBotError("referral_create", referralError.message, tgUser.id, "ensureProfile");
    } else {
      const { data: awarded, error: awardError } = await db.rpc("award_referral", {
        _referred_user_id: profile.id,
      });
      if (awardError) {
        await logBotError("referral_award", awardError.message, tgUser.id, "ensureProfile");
      } else if (awarded === true) {
        await notifyReferralReward(profile.id);
      }
    }
  }
  return { profile, created: true };
}

export type TaskRow = {
  id: string;
  name: string;
  description: string | null;
  platform: string;
  url: string | null;
  verification_type: string;
  telegram_chat_id: string | null;
  required: boolean;
  enabled: boolean;
  display_order: number;
};

export async function activeTasks(): Promise<TaskRow[]> {
  const { data } = await db
    .from("social_tasks")
    .select("*")
    .eq("enabled", true)
    .order("display_order", { ascending: true });
  const rows = (data ?? []) as TaskRow[];
  const seen = new Set<string>();
  return rows.filter((task) => {
    const telegramChat = normalizeTelegramChat(task.telegram_chat_id || task.url || "");
    const identity = task.verification_type === "telegram_auto_verification"
      ? `telegram:${telegramChat || task.id}`
      : `${task.platform.trim().toLowerCase()}:${(task.url || task.name).trim().toLowerCase()}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  }).sort((a, b) => {
    const aTelegram = a.verification_type === "telegram_auto_verification" ? 1 : 0;
    const bTelegram = b.verification_type === "telegram_auto_verification" ? 1 : 0;
    return aTelegram - bTelegram || a.display_order - b.display_order;
  });
}

function isTelegramMember(result: { status: string; is_member?: boolean }) {
  return ["creator", "owner", "administrator", "member"].includes(result.status) ||
    (result.status === "restricted" && result.is_member === true);
}

export async function completionsFor(userId: string) {
  const { data, error } = await db.from("task_completions").select("*").eq("user_id", userId);
  if (error) throw new Error(`Could not load task progress: ${error.message}`);
  return data ?? [];
}

/** Re-checks Telegram channel membership, then activates the account when everything is done. */
export async function refreshVerification(profile: Profile) {
  const tasks = await activeTasks();
  const missing: string[] = [];
  const telegram: Array<{ id: string; name: string; url: string | null; ok: boolean; error: string | null }> = [];

  // Each channel is checked at the same time, so the answer takes one round trip instead of one per channel.
  const settled = await Promise.allSettled(tasks.filter((task) => task.verification_type === "telegram_auto_verification").map(async (task) => {
    const chat = normalizeTelegramChat(task.telegram_chat_id || task.url || "");
    if (!chat) {
      return { id: task.id, name: task.name, url: task.url, ok: false, error: "configuration_missing" };
    }
    let ok = false;
    const res = await tg<{ status: string; is_member?: boolean }>("getChatMember", {
      chat_id: chat,
      user_id: profile.telegram_user_id,
    });
    if (res.ok && res.result) {
      ok = isTelegramMember(res.result);
    }
    const error = ok
      ? null
      : res.ok
        ? "not_joined"
        : `telegram_api:${res.description || "membership check failed"}`;
    // Never downgrade a previously verified membership on a transient API failure.
    if (ok) {
      const { error: completionError } = await db.from("task_completions").upsert(
        {
          user_id: profile.id,
          task_id: task.id,
          completed: true,
          verification_status: "verified",
          verification_method: "telegram_api",
          verified_at: new Date().toISOString(),
          completed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,task_id" },
      );
      if (completionError) throw new Error(`Could not save ${task.name}: ${completionError.message}`);
    } else if (res.ok) {
      // Telegram gave a definitive membership result, so keep progress accurate.
      const { error: completionError } = await db.from("task_completions").upsert(
        {
          user_id: profile.id,
          task_id: task.id,
          completed: false,
          verification_status: "failed",
          verification_method: "telegram_api",
        },
        { onConflict: "user_id,task_id" },
      );
      if (completionError) throw new Error(`Could not save ${task.name}: ${completionError.message}`);
    }
    // API/configuration failures do not overwrite an earlier verified membership.
    return { id: task.id, name: task.name, url: task.url, ok, error };
  }));
  // Every check finishes before a failure is reported, so no write is left running behind the reply.
  for (const result of settled) {
    if (result.status === "rejected") throw result.reason;
    telegram.push(result.value);
  }

  const done = await completionsFor(profile.id);
  const doneIds = new Set(done.filter((d) => d.completed).map((d) => d.task_id));
  for (const task of tasks) {
    if (task.required && !doneIds.has(task.id)) missing.push(task.name);
  }

  const allDone = missing.length === 0;
  if (allDone) {
    // Activation remains safe to retry. If the referral was already awarded on
    // first /start, award_referral returns false and cannot issue duplicate credit.
    const { data, error } = await db.rpc("activate_verified_profile", { _user_id: profile.id });
    if (error) {
      await logBotError("referral_activation", error.message, profile.telegram_user_id, "refreshVerification");
      throw new Error("Account activation could not be completed. Please try again.");
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.referral_awarded) await notifyReferralReward(profile.id);
  }
  return { allDone, missing, telegram, doneIds: [...doneIds] };
}

export async function notifyReferralReward(referredUserId: string) {
  const { data: referral } = await db
    .from("referrals")
    .select("referrer_id")
    .eq("referred_user_id", referredUserId)
    .eq("status", "verified")
    .maybeSingle();
  if (!referral) return;

  const [{ data: referrer }, { count }] = await Promise.all([
    db.from("profiles").select("telegram_user_id, credits_available").eq("id", referral.referrer_id).maybeSingle(),
    db
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_id", referral.referrer_id)
      .eq("status", "verified"),
  ]);
  if (!referrer) return;
  // Concurrent reconciliation can notify the same referrer many times. One shared lock avoids a burst.
  if (!(await acquireLock(`referral-notice:${referral.referrer_id}`, 15000))) return;

  const sent = await tg("sendMessage", {
    chat_id: referrer.telegram_user_id,
    parse_mode: "HTML",
    text:
      `🎉 <b>New Friend Joined!</b>\n\n` +
      `You earned:\n💰 <b>+1 Credit</b>\n\n━━━━━━━━━━\n\n` +
      `👥 Joined Referrals: <b>${count ?? 0}</b>\n` +
      `💰 Available Credits: <b>${referrer.credits_available}</b>\n\n` +
      `Keep inviting friends to unlock free Lovable Unlimited licenses!`,
  });
  if (!sent.ok) {
    await logBotError("telegram_api", sent.description ?? "Referral notification failed", referrer.telegram_user_id, "notifyReferralReward");
  }
}

/**
 * Safety net: if a referral exists but its first-start award was missed, award it now.
 * award_referral is idempotent, so this can run on every dashboard/bot load.
 */
export async function reconcileReferralCredits(referrerId: string) {
  const { data: pending } = await db
    .from("referrals")
    .select("referred_user_id, profiles!referrals_referred_user_id_fkey(status)")
    .eq("referrer_id", referrerId)
    .eq("status", "pending")
    .eq("credit_awarded", false)
    .limit(25);

  let awarded = 0;
  for (const row of (pending ?? []) as Array<{ referred_user_id: string; profiles?: { status?: string } | null }>) {
    const { data, error } = await db.rpc("award_referral", { _referred_user_id: row.referred_user_id });
    if (error) {
      await logBotError("referral_award", error.message, null, "reconcileReferralCredits");
      continue;
    }
    if (data === true) {
      awarded += 1;
      await notifyReferralReward(row.referred_user_id);
    }
  }
  return awarded;
}




export async function redeem(profileId: string, rewardId: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db.rpc("redeem_reward", {
      _user_id: profileId,
      _reward_id: rewardId,
      _generated_key: makeLicenseKey(),
    });
    if (error) {
      // A generated-key collision rolls back the whole database transaction,
      // so retrying cannot double-charge credits or create a partial redemption.
      if (error.code === "23505" && attempt < 2) continue;
      throw new Error(error.message);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("redemption_failed");
    return row as { license_key: string; duration_days: number; credits_used: number; reward_name: string };
  }
  throw new Error("license_key_generation_failed");
}
