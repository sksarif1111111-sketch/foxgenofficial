import { queryOptions } from "@tanstack/react-query";
import { createServerFn, getRequestHeader } from "@tanstack/react-start";
import { resolveInrRate } from "@/lib/currency";

export const displayPreferences = createServerFn({ method: "GET" }).handler(async () => {
  const { getSettings } = await import("@/lib/hub.server");
  const settings = await getSettings();
  const detected = (getRequestHeader("cf-ipcountry") ?? "").trim().toUpperCase();
  const cookie = getRequestHeader("cookie") ?? "";
  const preference = /(?:^|;\s*)foxgen_currency=INR(?:;|$)/.test(cookie)
    ? "INR"
    : /(?:^|;\s*)foxgen_currency=USD(?:;|$)/.test(cookie)
      ? "USD"
      : null;
  return {
    detectedCountry: /^[A-Z]{2}$/.test(detected) ? detected : null,
    preference: preference as "INR" | "USD" | null,
    inrRate: resolveInrRate(settings["inr_per_usd"]),
  };
});

export const displayPreferencesQuery = queryOptions({
  queryKey: ["display-preferences"],
  queryFn: () => displayPreferences(),
  staleTime: 60_000,
});
