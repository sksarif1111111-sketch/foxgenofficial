import { db, getSettings } from "./hub.server";
import { supplierDirectory, SUPPLIER_ADDRESSES } from "./reseller.server";
import { CUSTOM_RESELLER_URL_KEY } from "./custom-reseller";
import { supplierOf } from "./supplier-policy";
import { apiHost, type OrderSources } from "./product-source";

/** Supplier name/host per supplier id and order counts per product and channel (cancelled, expired and rejected orders excluded). */
export async function productSources() {
  const [directory, settings, counted] = await Promise.all([supplierDirectory(), getSettings(), db.rpc("admin_product_order_sources")]);
  if (counted.error) throw new Error("Could not load order sources. Please retry.");
  const suppliers = new Map<string, { name: string; host: string }>();
  for (const entry of directory) {
    const address = entry.feed?.feed_url ?? (entry.id === "custom" ? settings[CUSTOM_RESELLER_URL_KEY] : SUPPLIER_ADDRESSES[entry.id]);
    suppliers.set(entry.id, { name: entry.name, host: apiHost(address) });
  }
  const orders = new Map<string, OrderSources>();
  for (const row of (counted.data ?? []) as Array<{ product_id: string; channel: string; orders: number }>) {
    const entry = orders.get(row.product_id) ?? { website: 0, telegram: 0 };
    if (row.channel === "telegram") entry.telegram += Number(row.orders); else entry.website += Number(row.orders);
    orders.set(row.product_id, entry);
  }
  return {
    of(row: { id: string; reseller_product_id?: string | null }) {
      const id = supplierOf(row.reseller_product_id);
      const supplier = id ? suppliers.get(id) ?? { name: "Removed reseller API", host: "" } : null;
      const source = orders.get(row.id) ?? { website: 0, telegram: 0 };
      return { supplier_name: supplier?.name ?? null, supplier_host: supplier?.host ?? "", orders_website: source.website, orders_telegram: source.telegram };
    },
  };
}
