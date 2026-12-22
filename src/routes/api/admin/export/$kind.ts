import { createFileRoute } from "@tanstack/react-router";

const KINDS = ["products", "orders", "members"] as const;
type Kind = (typeof KINDS)[number];
const kolkata = (value: string | null | undefined) => value ? new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" }) : "";

/** Admin-only spreadsheet downloads of the complete product, order and member lists. */
export const Route = createFileRoute("/api/admin/export/$kind")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try { const { requireAdminAccess } = await import("@/lib/admin-access.server"); await requireAdminAccess(); }
        catch { return new Response("Unauthorized", { status: 401 }); }
        const kind = KINDS.find((k) => k === params.kind) as Kind | undefined;
        if (!kind) return new Response("Not found", { status: 404 });
        const { db } = await import("@/lib/hub.server");
        const { toCsv, supplierLabel } = await import("@/lib/product-source");
        /** Reads every row in stable pages; a failed page fails the whole download. */
        const all = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) => {
          const out: T[] = [];
          for (let from = 0; ; from += 1000) {
            const { data, error } = await page(from, from + 999);
            if (error) throw new Error("read failed");
            out.push(...(data ?? []));
            if ((data ?? []).length < 1000) return out;
          }
        };
        let csv: string;
        try {
          if (kind === "products") {
            const { productSources } = await import("@/lib/admin-product-sources.server");
            const sources = await productSources();
            const rows = await all((from, to) => db.from("products").select("id,name,reseller_product_id,own_stock,status,shop_published,availability,stock_mode,stock_quantity,price_usdt,price_inr,price_stars,duration_label,created_at").order("shop_order").order("created_at").order("id").range(from, to));
            csv = toCsv(
              ["Product", "Source (supplier API)", "Supplier product ID", "My own stock", "Status", "Published", "Availability", "Stock left", "Price USDT", "Price INR", "Price Stars", "Duration", "Website orders", "Telegram bot orders", "Added (Kolkata)"],
              rows.map((r) => { const s = sources.of(r); return [r.name, supplierLabel(s.supplier_name, s.supplier_host), r.reseller_product_id, r.own_stock ? "Yes" : "No", r.status, r.shop_published ? "Yes" : "No", r.availability, r.stock_mode === "tracked" ? r.stock_quantity : "Not counted", r.price_usdt, r.price_inr, r.price_stars, r.duration_label, s.orders_website, s.orders_telegram, kolkata(r.created_at)]; }),
            );
          } else if (kind === "orders") {
            const rows = await all((from, to) => db.from("shop_orders").select("order_number,created_at,channel,status,customer_name,telegram_user_id,currency,subtotal,discount,coupon_code,total,stars_total,payment_method_name,payment_reference,delivered_at,shop_order_items(product_name,quantity)").order("created_at", { ascending: false }).order("id").range(from, to));
            csv = toCsv(
              ["Order", "Placed (Kolkata)", "Came from", "Status", "Buyer", "Telegram ID", "Items", "Currency", "Subtotal", "Discount", "Coupon", "Total", "Stars", "Payment method", "UTR / Order ID", "Delivered (Kolkata)"],
              rows.map((r) => [r.order_number, kolkata(r.created_at), r.channel === "telegram" ? "Telegram bot" : "Website", r.status, r.customer_name, r.telegram_user_id == null ? "" : String(r.telegram_user_id), (r.shop_order_items ?? []).map((i) => `${i.quantity}× ${i.product_name}`).join("; "), r.currency, r.subtotal, r.discount, r.coupon_code, r.total, r.stars_total, r.payment_method_name, r.payment_reference, kolkata(r.delivered_at)]),
            );
          } else {
            const rows = await all((from, to) => db.from("profiles").select("member_number,telegram_user_id,telegram_username,first_name,last_name,status,credits_available,credits_earned,credits_spent,country_code,created_at").order("created_at").order("id").range(from, to));
            csv = toCsv(
              ["Member no.", "Telegram ID", "Username", "First name", "Last name", "Status", "Credits available", "Credits earned", "Credits spent", "Country", "Joined (Kolkata)"],
              rows.map((r) => [r.member_number, String(r.telegram_user_id), r.telegram_username, r.first_name, r.last_name, r.status, r.credits_available, r.credits_earned, r.credits_spent, r.country_code, kolkata(r.created_at)]),
            );
          }
        } catch {
          return new Response("Could not prepare this download. Please try again.", { status: 500 });
        }
        const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="foxy-${kind}-${day}.csv"`, "Cache-Control": "no-store" } });
      },
    },
  },
});
