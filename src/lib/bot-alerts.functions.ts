import { requireAdminPassword } from "@/lib/admin-access.middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const botAlertsOverview = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { botAlertOverview } = await import("@/lib/bot-alerts.server");
  return botAlertOverview();
});

export const botSendAnnouncement = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ message: z.string().trim().min(1).max(3500) }).parse(input))
  .handler(async ({ data }) => {
    const { queueAnnouncement, startBotAlertSending } = await import("@/lib/bot-alerts.server");
    const result = await queueAnnouncement(data.message);
    if (result.ok) await startBotAlertSending();
    return result;
  });

export const botNotifyProduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), kind: z.enum(["product_new", "product_hot"]) }).parse(input))
  .handler(async ({ data }) => {
    const { queueProductAlert, startBotAlertSending } = await import("@/lib/bot-alerts.server");
    const result = await queueProductAlert(data.kind, data.id, "admin");
    if (result.ok) await startBotAlertSending();
    return result;
  });

/** One sending round; the Admin page calls it in a loop so delivery starts at once instead of waiting for the timer. */
export const botAlertsPump = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { pumpBotAlerts } = await import("@/lib/bot-alerts.server");
  return pumpBotAlerts(6000);
});

export const botAlertsSetNight = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ sendAtNight: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const { setSetting } = await import("@/lib/hub.server");
    await setSetting("bot_alerts_night", data.sendAtNight ? "send" : "hold");
    return { ok: true };
  });
