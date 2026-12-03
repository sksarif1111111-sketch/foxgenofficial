import { createFileRoute } from "@tanstack/react-router";
import { shopActionSchema } from "@/lib/shop-actions.contract";

/** CRM → Store actions. Every action runs once per request key and answers {ok:true,...} or {ok:false,error,code,message}. */
export const Route = createFileRoute("/api/public/shop/v1/actions")({
  server: { handlers: { POST: async ({ request }) => {
    const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
    const fail = (status: number, error: string) => json({ ok: false, error, code: error }, status);
    const key = process.env["SHOP_CRM_ACTION_KEY"];
    const { keyMatches } = await import("@/lib/shop-api.server");
    const supplied = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!key || !supplied || !await keyMatches(supplied, key)) return fail(401, "UNAUTHORIZED");
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 16384) return fail(400, "BODY_TOO_LARGE");
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return fail(400, "INVALID_JSON"); }
    const parsed = shopActionSchema.safeParse(input);
    if (!parsed.success) return fail(400, "INVALID_ACTION_INPUT");
    const data = parsed.data;
    if (data.action === "message_customer" && !data.order_id && !data.customer_id) return fail(400, "INVALID_ACTION_INPUT");
    const crm = await import("@/lib/shop-crm-actions.server");
    // Idempotency-Key header wins; otherwise the exact request body identifies a retry.
    const header = request.headers.get("idempotency-key")?.trim();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)));
    const requestKey = header && header.length <= 200 ? `key:${header}` : `body:${Array.from(digest, b => b.toString(16).padStart(2, "0")).join("")}`;
    // An audience check changes nothing, so it always answers with the current count instead of a stored reply.
    const result = data.action === "broadcast_announcement" && data.dry_run ? await crm.runShopAction(data) : await crm.onceForRequest(requestKey, data.action, () => crm.runShopAction(data));
    return json(result.body, result.status);
  } } },
});
