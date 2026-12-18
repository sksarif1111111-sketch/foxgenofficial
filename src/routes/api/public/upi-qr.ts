import { createFileRoute } from "@tanstack/react-router";

/** Scanner picture for the store's own UPI ID and an exact amount. The recipient is never taken from the address, so it cannot be pointed at anyone else. */
export const Route = createFileRoute("/api/public/upi-qr")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const amount = Number(url.searchParams.get("am"));
        if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return new Response("Invalid amount", { status: 400 });
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const method = await db.from("payment_methods").select("recipient,config").eq("provider", "upi").eq("enabled", true).order("channel").limit(1).maybeSingle();
        if (method.error || !method.data?.recipient) return new Response("Unavailable", { status: 404 });
        const config = method.data.config as Record<string, unknown> | null;
        const name = typeof config?.["account_name"] === "string" ? config["account_name"] : null;
        const { qrPng, upiPayLink } = await import("@/lib/upi-qr");
        const png = qrPng(upiPayLink({ upiId: method.data.recipient, name, amount, note: url.searchParams.get("tn") }));
        return new Response(png.buffer as ArrayBuffer, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
      },
    },
  },
});
