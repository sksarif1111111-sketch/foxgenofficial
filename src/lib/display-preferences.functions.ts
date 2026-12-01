import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { resolveInrRate } from "@/lib/currency";

export const displayPreferences = createServerFn({ method: "GET" }).handler(async () => {
  const { getSettings } = await import("@/lib/hub.server");
  const settings = await getSettings();
  const request = getRequest();
  const detected = (request.headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
  return {
    detectedCountry: /^[A-Z]{2}$/.test(detected) ? detected : null,
    inrRate: resolveInrRate(settings["inr_per_usd"]),
  };
});

export const displayPreferencesQuery = queryOptions({
  queryKey: ["display-preferences"],
  queryFn: () => displayPreferences(),
  staleTime: 60_000,
});
