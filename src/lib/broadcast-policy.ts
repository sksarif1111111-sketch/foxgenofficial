export const BROADCAST_DAILY_CAP = 2;
export const BROADCAST_MIN_GAP_MS = 30 * 60 * 1000;

export function kolkataParts(now: Date) {
  const shifted = new Date(now.getTime() + 330 * 60_000);
  return {
    hour: shifted.getUTCHours(),
    dayStart: new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 330 * 60_000),
  };
}

export function isBroadcastQuietHours(now: Date): boolean {
  const { hour } = kolkataParts(now);
  return hour >= 22 || hour < 9;
}

export function userCanReceivePromotion(input: {
  promoOptOut?: boolean | null;
  blockedAt?: string | null;
  sentToday: number;
  lastSentAt?: string | null;
  now: Date;
}): boolean {
  const gapPassed = !input.lastSentAt || input.now.getTime() - Date.parse(input.lastSentAt) >= BROADCAST_MIN_GAP_MS;
  // The owner removed Stop offers: an old opt-out no longer excludes anyone.
  return !input.blockedAt && input.sentToday < BROADCAST_DAILY_CAP && gapPassed && !isBroadcastQuietHours(input.now);
}

export function campaignCanRun(input: { masterEnabled: boolean; lastRunAt?: string | null; now: Date }): boolean {
  if (!input.masterEnabled || isBroadcastQuietHours(input.now)) return false;
  return !input.lastRunAt || input.now.getTime() - Date.parse(input.lastRunAt) >= BROADCAST_MIN_GAP_MS;
}

export function nextBroadcastRun(now: Date, repeat: string): Date | null {
  if (repeat === "daily") return new Date(now.getTime() + 86400_000);
  if (repeat === "weekly") return new Date(now.getTime() + 7 * 86400_000);
  return null;
}

/** Operational announcements reach every bot user except blocked chats; Stop offers only excludes promotions. */
export function announcementAudience(profiles: ReadonlyArray<{ promo_opt_out?: boolean | null; bot_blocked_at?: string | null }>) {
  let optedOut = 0, blocked = 0;
  for (const profile of profiles) {
    if (profile.bot_blocked_at) blocked++;
    else if (profile.promo_opt_out) optedOut++;
  }
  return { total: profiles.length, eligible: profiles.length - blocked, opted_out: optedOut, blocked };
}

/** Plain CRM text made safe for Telegram HTML; null when it no longer fits one broadcast message. */
export function announcementText(message: string): string | null {
  const safe = message.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return safe && safe.length <= 3500 ? safe : null;
}
