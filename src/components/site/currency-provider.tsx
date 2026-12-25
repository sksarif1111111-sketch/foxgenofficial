import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMatch } from "@tanstack/react-router";
import { useCustomerSession } from "@/components/site/customer-session";
import { displayPreferencesQuery } from "@/lib/display-preferences.functions";
import { productPriceParts, resolveDisplayCurrency, type DisplayCurrency } from "@/lib/currency";

type CurrencyContextValue = {
  currency: DisplayCurrency;
  inrRate: number;
  priceParts: typeof productPriceParts;
};

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: "USD",
  inrRate: 100,
  priceParts: productPriceParts,
});

const FALLBACK = { detectedCountry: null, inrRate: 100 };

export function CurrencyProvider({ children }: { children: ReactNode }) {
  // The first page already carries this answer; asking again would hold the whole page until it returned.
  const carried = useMatch({ from: "__root__", select: (match) => match.loaderData?.preferences });
  const { data = carried ?? FALLBACK } = useQuery({ ...displayPreferencesQuery, ...(carried ? { initialData: carried } : {}) });
  const { user } = useCustomerSession();
  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const accountCountry = typeof metadata["country_code"] === "string" ? metadata["country_code"] : null;
  const value = useMemo<CurrencyContextValue>(() => ({
    currency: resolveDisplayCurrency({ accountCountry, detectedCountry: data.detectedCountry }),
    inrRate: data.inrRate,
    priceParts: (product, currency) => productPriceParts(product, currency, data.inrRate),
  }), [accountCountry, data.detectedCountry, data.inrRate]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export const useCurrency = () => useContext(CurrencyContext);
