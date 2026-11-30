import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useCustomerSession } from "@/components/site/customer-session";
import { displayPreferencesQuery } from "@/lib/display-preferences.functions";
import { productPriceParts, resolveDisplayCurrency, type DisplayCurrency } from "@/lib/currency";

type CurrencyContextValue = {
  currency: DisplayCurrency;
  inrRate: number;
  setCurrency: (currency: DisplayCurrency) => void;
  priceParts: typeof productPriceParts;
};

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: "USD",
  inrRate: 100,
  setCurrency: () => undefined,
  priceParts: productPriceParts,
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(displayPreferencesQuery);
  const { user } = useCustomerSession();
  const [preference, setPreference] = useState<DisplayCurrency | null>(data.preference);
  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const accountCountry = typeof metadata["country_code"] === "string" ? metadata["country_code"] : null;
  const value = useMemo<CurrencyContextValue>(() => ({
    currency: resolveDisplayCurrency({ preference, accountCountry, detectedCountry: data.detectedCountry }),
    inrRate: data.inrRate,
    setCurrency: (currency) => {
      setPreference(currency);
      document.cookie = `foxgen_currency=${currency}; Path=/; Max-Age=31536000; SameSite=Lax`;
    },
    priceParts: (product, currency) => productPriceParts(product, currency, data.inrRate),
  }), [accountCountry, data.detectedCountry, data.inrRate, preference]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export const useCurrency = () => useContext(CurrencyContext);
