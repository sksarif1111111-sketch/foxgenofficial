export type SupplierId = 'reseller' | 'digihup' | 'custom';
export function supplierOf(id: string | null | undefined): SupplierId | null {
  if (!id) return null;
  if (id.startsWith('custom:')) return 'custom';
  return id.startsWith('digihup:') ? 'digihup' : 'reseller';
}
export function supplierEnabled(id: SupplierId, settings: Record<string, string>) { return settings[`supplier_disabled_${id}`] !== 'true'; }