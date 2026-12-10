export type SupplierId = 'reseller' | 'digihup' | 'custom' | `api${number}`;
/** Added reseller APIs namespace their product ids as `api<N>:<id>`; unprefixed ids belong to the original supplier. */
export function supplierOf(id: string | null | undefined): SupplierId | null {
  if (!id) return null;
  const added = /^(api\d+):/.exec(id);
  if (added) return added[1] as SupplierId;
  if (id.startsWith('custom:')) return 'custom';
  return id.startsWith('digihup:') ? 'digihup' : 'reseller';
}
export function supplierEnabled(id: SupplierId, settings: Record<string, string>) { return settings[`supplier_disabled_${id}`] !== 'true'; }
/** The owner's margin for one reseller, or null when none was applied (prices then stay manual). */
export function supplierMargin(id: SupplierId, settings: Record<string, string>): number | null {
  const raw = settings[`supplier_margin_${id}`];
  if (raw === undefined || raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1000 ? value : null;
}
