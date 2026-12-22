/** Where a product comes from and where its orders came from; shared by the Admin list and the downloads. */
export type OrderSources = { website: number; telegram: number };

/** Host of a supplier address, never the path or key. */
export function apiHost(url: string | null | undefined): string {
  if (!url) return "";
  try { return new URL(url).host; } catch { return ""; }
}

export function supplierLabel(name: string | null | undefined, host: string | null | undefined): string {
  if (!name) return "Store managed";
  return host ? `${name} · ${host}` : name;
}

export function orderSourceLabel(sources: OrderSources): string {
  if (!sources.website && !sources.telegram) return "No orders yet";
  return `Website ${sources.website} · Telegram bot ${sources.telegram}`;
}

/** Spreadsheet-safe CSV: quotes every cell and defuses cells a spreadsheet would run as a formula. */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (value: string | number | null | undefined) => {
    let text = value == null ? "" : String(value);
    if (typeof value !== "number" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
