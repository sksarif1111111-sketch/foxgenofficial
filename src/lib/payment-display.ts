/** Display branding only; never alter configured recipients or historical payment records. */
export function paymentDisplayName(method: { provider: string; name: string }): string {
  return method.provider === "upi" ? "UPI" : method.name;
}
export function paymentDisplayNetwork(method: { provider: string; network: string | null }): string | null {
  return method.provider === "upi" ? "UPI" : method.network;
}
/** What the buyer pastes after paying: UPI has a UTR / reference number, Binance and crypto have an Order ID. Never "transaction ID". */
export function paymentReferenceLabel(method: { provider: string; currency?: string | null } | null | undefined): string {
  if (!method) return "UTR number or Order ID";
  if (method.provider === "upi" || method.currency === "INR") return "UTR number / Reference number";
  return "Order ID";
}
