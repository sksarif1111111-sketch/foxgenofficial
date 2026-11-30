/** Display branding only; never alter configured recipients or historical payment records. */
export function paymentDisplayName(method: { provider: string; name: string }): string {
  return method.provider === "upi" ? "PhonePe" : method.name;
}
export function paymentDisplayNetwork(method: { provider: string; network: string | null }): string | null {
  return method.provider === "upi" ? "PhonePe" : method.network;
}