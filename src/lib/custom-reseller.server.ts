import { normalizeCustomFeedUrl, parseCustomResellerFeed } from "./custom-reseller";

/** Fetches only the Admin-configured JSON catalogue; the optional server key and cookies never reach the browser. */
export async function fetchCustomResellerProducts(url: string, source?: { key: string | null; prefix: string }) {
  const catalogueUrl = normalizeCustomFeedUrl(url);
  // An added reseller sends only its own key; the first custom feed keeps its server secret.
  const key = source ? source.key : process.env["CUSTOM_RESELLER_API_KEY"];
  let response: Response;
  try {
    response = await fetch(catalogueUrl, {
      headers: { Accept: "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      credentials: "omit",
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    throw new Error(timeout ? "The reseller feed did not respond within 20 seconds." : "Could not reach the reseller feed. Check its HTTPS URL.");
  }
  if (response.status >= 300 && response.status < 400) throw new Error("The reseller feed redirected to another address. Enter its final HTTPS URL.");
  if (!response.ok) throw new Error(`The reseller feed returned HTTP ${response.status}. Previous products and prices were kept.`);
  const body = await response.text();
  if (body.length > 5_000_000) throw new Error("The reseller feed is larger than 5 MB. Use a JSON product-list endpoint.");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error("The reseller feed did not return valid JSON.");
  }
  return source ? parseCustomResellerFeed(json, source.prefix) : parseCustomResellerFeed(json);
}
