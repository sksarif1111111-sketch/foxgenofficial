import { useCurrency } from "@/components/site/currency-provider";

export function CurrencySwitch({ tabIndex, showCode = false }: { tabIndex?: number; showCode?: boolean }) {
  const { currency, setCurrency } = useCurrency();
  const next = currency === "INR" ? "USD" : "INR";
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      aria-label={`Display prices in ${next === "INR" ? "Indian rupees" : "US dollars"}`}
      title={`Prices: ${currency}. Switch to ${next}`}
      onClick={() => setCurrency(next)}
      className="inline-flex h-10 min-w-11 items-center justify-center rounded-full border border-border bg-card px-2 text-xs font-bold tabular-nums text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {currency === "INR" ? "₹" : "$"}{showCode && <span className="ml-1">{currency}</span>}
    </button>
  );
}
