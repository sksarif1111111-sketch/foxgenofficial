import { BRAND, BRAND_SHARE_IMAGE } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { Button } from "@/components/ui/button";
import { useCustomerSession } from "@/components/site/customer-session";
import { SignInButton, useCustomerSignIn } from "@/components/site/customer-auth-dialog";
import { customerPlaceOrder, customerSubmitPayment, customerConfirmEmails, customerCancelOrder, customerMyOrders } from "@/lib/customer-shop.functions";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, notFound, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { shopListingOptions } from "@/lib/storefront.queries";
import { parsePageParam, type ListingSort } from "@/lib/shop-listing";
import { brandListing } from "@/lib/brand-listings";
import { listingHeading, shopHead } from "@/lib/shop-seo";
import { StorefrontError, StorefrontMissing } from "@/components/site/storefront-error";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy as CopyIcon,
  Mail,
  PackageOpen,
  Pencil,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  shopCatalog,
  shopWallet,
  type MyOrder,
  type ShopCatalog,
} from "@/lib/shop.functions";
import { ProductBanner } from "@/components/site/product-banner";
import { cartItems, consumeCartLine, validUnits } from "@/lib/store-cart";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import { ProductLogo } from "@/components/site/product-logo";
import { PriceTag, ProductCard, StockPill } from "@/components/site/product-card";
import { MORE_CATEGORY, STORE_CATEGORIES, categoryLabel, categoryOf } from "@/lib/store-categories";
import { cleanProductText } from "@/lib/product-content";
import { ProofUpload, type ProofFile } from "@/components/site/proof-upload";
import { validDeliveryEmails, customerErrorMessage, canReviewCheckout } from "@/lib/store-order.policy";
import { paymentDisplayName, paymentReferenceLabel } from "@/lib/payment-display";
import { MAX_ORDER_UNITS, QUANTITY_PICKS } from "@/lib/telegram-marketplace.policy";
import { UpiQr } from "@/components/site/upi-qr";
import { BinanceQr } from "@/components/site/binance-qr";
import { ReviewCountdown } from "@/components/site/review-countdown";
import { CouponBox, type AppliedCoupon } from "@/components/site/coupon-box";
import { useCurrency } from "@/components/site/currency-provider";
import { resolveDisplayCurrency } from "@/lib/currency";
import { displayPreferencesQuery } from "@/lib/display-preferences.functions";
import { StoreInstallCard } from "@/components/site/store-install";

type ShopSearch = { brand?: string; product?: string; category?: string; q?: string; sort?: ListingSort; page?: number; buy?: boolean; cart?: boolean; view?: "orders" };

export const Route = createFileRoute("/shop")({
  validateSearch: (s: Record<string, unknown>): ShopSearch => ({
    page: parsePageParam(s.page),
    sort: s.sort === "low" || s.sort === "high" ? s.sort : undefined,
    product: typeof s.product === "string" ? s.product : undefined,
    brand: typeof s.brand === "string" && s.brand ? s.brand.slice(0, 40) : undefined,
    category: typeof s.category === "string" ? s.category : undefined,
    q: typeof s.q === "string" && s.q.trim() ? s.q.trim().slice(0, 80) : undefined,
    buy: s.buy === true || s.buy === "true" || s.buy === "1" || s.buy === 1 ? true : undefined,
    cart: s.cart === true || s.cart === "true" ? true : undefined,
    view: s.view === "orders" ? "orders" : undefined,
  }),
  loaderDeps: ({ search }) => ({ page: search.page, brand: search.brand, category: search.category, q: search.q, sort: search.sort }),
  loader: async ({ context, deps, location }) => {
    if (deps.page === 1) {
      const url = new URL(location.href, BRAND.site);
      url.searchParams.delete("page");
      throw redirect({ href: url.pathname + url.search, statusCode: 301 });
    }
    // A price sort follows the currency the visitor is shown, which the first page already knows from their location.
    const currency = deps.sort ? resolveDisplayCurrency({ detectedCountry: (await context.queryClient.ensureQueryData(displayPreferencesQuery)).detectedCountry }) : undefined;
    const result = await context.queryClient.ensureQueryData(shopListingOptions({ ...deps, page: deps.page ?? 1, ...(currency ? { currency } : {}) }));
    if (result.outOfRange) throw notFound();
    return { ...result, sortCurrency: currency ?? null };
  },
  errorComponent: StorefrontError,
  notFoundComponent: StorefrontMissing,
  head: ({ loaderData, match }) => {
    const seo = shopHead({ search: match.search, data: loaderData });
    return {
      links: seo.canonicalPath ? [{ rel: "canonical", href: BRAND.site + seo.canonicalPath }] : [],
      meta: [
        { title: seo.title },
        ...(seo.index ? [] : [{ name: "robots", content: "noindex, follow" }]),
        { name: "description", content: seo.description },
        ...(seo.canonicalPath ? [{ property: "og:url", content: BRAND.site + seo.canonicalPath }] : []),
        { property: "og:title", content: seo.title },
        { property: "og:description", content: seo.description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { property: "og:image", content: BRAND_SHARE_IMAGE },
        { name: "twitter:image", content: BRAND_SHARE_IMAGE },
      ],
    };
  },
  component: ShopPage,
});

type Product = ShopCatalog["products"][number];
type Method = ShopCatalog["methods"][number];
type Step = "list" | "detail" | "quantity" | "review" | "pay" | "email" | "done" | "orders";
type OrderDraft = {
  id: string;
  order_number: string;
  total: number | null;
  currency: string;
  payment_method_name: string | null;
  payment_network: string | null;
  payment_recipient: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "Awaiting payment",
  payment_submitted: "Payment submitted",
  awaiting_email: "Awaiting your email",
  under_review: "Under review",
  payment_confirmed: "Payment confirmed",
  awaiting_fulfillment: "Preparing your access",
  delivered: "Delivered",
  rejected: "Rejected",
  expired: "Expired",
  cancelled: "Cancelled",
};

const CHECKOUT_STEPS: Array<{ id: Step; label: string }> = [
  { id: "quantity", label: "Quantity" },
  { id: "review", label: "Review" },
  { id: "pay", label: "Payment" },
  { id: "email", label: "Delivery" },
  { id: "done", label: "Done" },
];

const SORTS = { recommended: "Recommended", low: "Price: low to high", high: "Price: high to low" } as const;

const btnPrimary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-ember transition hover:brightness-105 disabled:pointer-events-none disabled:opacity-50";
const btnGhost =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 text-sm font-semibold transition hover:bg-muted disabled:opacity-50";
const field =
  "mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20";

function Copy({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button variant="ghost"
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium transition hover:bg-muted"
    >
      {done ? <Check className="size-3.5 text-success" /> : <CopyIcon className="size-3.5" />}
      {done ? "Copied" : label}
    </Button>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone =
    status === "delivered" || status === "payment_confirmed"
      ? "bg-success/10 text-success"
      : status === "rejected" || status === "cancelled" || status === "expired"
        ? "bg-destructive/10 text-destructive"
        : "bg-warning/15 text-warning-foreground";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-border bg-card p-4 shadow-soft sm:p-7 ${className}`}>{children}</section>;
}

function Stepper({ step }: { step: Step }) {
  const index = CHECKOUT_STEPS.findIndex((s) => s.id === step);
  return (
    <ol className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto">
      {CHECKOUT_STEPS.map((s, i) => (
        <li key={s.id} className="flex shrink-0 items-center gap-2">
          <span
            className={`flex size-6 items-center justify-center rounded-full text-[11px] font-semibold ${
              i < index ? "bg-success text-success-foreground" : i === index ? "bg-ink text-ink-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            {i < index ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className={`text-xs font-medium ${i === index ? "text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
          {i < CHECKOUT_STEPS.length - 1 && <ChevronRight className="size-3.5 text-muted-foreground/60" />}
        </li>
      ))}
    </ol>
  );
}

function ShopPage() {
  const { product, cart, buy, view } = Route.useSearch();
  // Re-read the catalogue and isolate payment state when a new product is opened from /shop.
  return <ShopFlow key={JSON.stringify([product, cart, buy, view])} />;
}

function ShopFlow() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/shop" });
  const initialListing = Route.useLoaderData();
  const { currency } = useCurrency();
  // The server-made list is reused only when it was sorted in the currency this visitor sees; otherwise the sorted list is asked for again.
  const seeded = !search.sort || initialListing.sortCurrency === currency;
  const listingQ = useQuery({ ...shopListingOptions({ page: search.page ?? 1, brand: search.brand, category: search.category, q: search.q, sort: search.sort, currency }), ...(seeded ? { initialData: initialListing } : { placeholderData: initialListing }) });
  const listing = listingQ.data ?? initialListing;
  const loadCatalog = useServerFn(shopCatalog);
  const { user, ready } = useCustomerSession();
  const openSignIn = useCustomerSignIn();
  const signedIn = canReviewCheckout(user);
  const pendingStep = useRef<"quantity" | "review" | null>(null);
  const promptedProduct = useRef<string | null>(null);
  const place = useServerFn(customerPlaceOrder);
  const submit = useServerFn(customerSubmitPayment);
  const confirmEmails = useServerFn(customerConfirmEmails);
  const loadOrders = useServerFn(customerMyOrders);
  const cancel = useServerFn(customerCancelOrder);
  const loadWallet = useServerFn(shopWallet);

  const [token, setToken] = useState("");
  const [catalog, setCatalog] = useState<ShopCatalog | null>(null);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [step, setStep] = useState<Step>("list");
  const [product, setProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  // Typed quantity (Custom Quantity); null while a quick pick is used.
  const [customQty, setCustomQty] = useState<string | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [draft, setDraft] = useState<OrderDraft | null>(null);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<ProofFile | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [emails, setEmails] = useState("");
  const [emailSummary, setEmailSummary] = useState("");
  const [wallet, setWallet] = useState<{ balance: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const actionLock=useRef(false);
  const checkoutKey=useRef('');
  const [coupon,setCoupon]=useState<AppliedCoupon|null>(null);
  const [orderPage,setOrderPage]=useState(1);
  const ordersVersion=useRef(0);
  const [ordersLoading,setOrdersLoading]=useState(false);
  const [ordersError,setOrdersError]=useState('');
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(search.q ?? "");
  useEffect(() => {
    setQuery(search.q ?? "");
  }, [search.q]);
  useEffect(() => {
    if (query.trim() === (search.q ?? "")) return;
    const timer = window.setTimeout(() => {
      void navigate({ search: (prev) => ({ ...prev, q: query.trim() || undefined, page: undefined }), replace: true, resetScroll: false });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, search.q, navigate]);
  const sort = search.sort ?? "recommended";
  const brand = brandListing(search.brand);
  const category = search.category ?? (search.brand ? "" : "all");

  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("t");
    const stored = localStorage.getItem("foxgen_hub_token");
    const value = fromUrl ?? stored ?? "";
    if (fromUrl) localStorage.setItem("foxgen_hub_token", fromUrl);
    setToken(value);
  }, []);

  useEffect(() => {
    // Payment methods and complete product text are needed only for the existing checkout flow, not the crawlable listing.
    if (!search.product) return;
    void loadCatalog({ data: undefined }).then(setCatalog).catch(() => setError("Could not load the store right now."));
  }, [loadCatalog, search.product]);

  // Deep link from Home: /shop?product=<id> opens that product.
  useEffect(() => {
    if (!catalog || !search.product || !ready) return;
    const match = catalog.products.find((p) => p.id === search.product);
    if (match) {
      setProduct(match);
      const saved = search.cart && search.buy ? cartItems().find(item => item.id === match.id) : undefined;
      const units = saved?.quantity ?? match.min_units;
      setQuantity(units);
      const preset = QUANTITY_PICKS.some(n => n === units) && validUnits(units, match);
      setCustomQty(preset ? null : String(units));
      if (search.buy && match.purchasable && !signedIn) {
        setStep("detail");
        pendingStep.current = "quantity";
        if (promptedProduct.current !== match.id) {
          promptedProduct.current = match.id;
          openSignIn(`/shop?product=${match.id}&buy=true${search.cart ? "&cart=true" : ""}`);
        }
      } else setStep(search.buy && match.purchasable ? "quantity" : "detail");
    } else {
      setError("This product is no longer listed. Please select another product.");
    }
  }, [catalog, search.product, search.buy, search.cart, ready, signedIn, openSignIn]);

  useEffect(() => {
    if (signedIn && pendingStep.current) {
      setStep(pendingStep.current);
      pendingStep.current = null;
    } else if (ready && !signedIn && step === "review") setStep("quantity");
  }, [signedIn, ready, step]);

  const enterCheckout = (next: "quantity" | "review") => {
    if (!product || !ready) return;
    if (!signedIn) {
      pendingStep.current = next;
      openSignIn(`/shop?product=${product.id}&buy=true${search.cart ? "&cart=true" : ""}`);
      return;
    }
    setStep(next);
  };

  useEffect(() => {
    if (search.view === "orders") setStep("orders");
  }, [search.view]);

  const refreshOrders = useCallback(async () => {
    const version=++ordersVersion.current;
    setOrders([]);
    if (!user) {setOrdersLoading(false);return;}
    setOrdersLoading(true);setOrdersError('');
    try {const result=await loadOrders({data:{page:orderPage}});if(version===ordersVersion.current)setOrders(result);}
    catch {if(version===ordersVersion.current)setOrdersError('Could not load your orders. Try again.');}
    finally {if(version===ordersVersion.current)setOrdersLoading(false);}
  }, [loadOrders, user, orderPage]);

  useEffect(() => {
    void refreshOrders();
  }, [refreshOrders]);

  const refreshWallet = useCallback(async () => {
    if (!token) return;
    try {
      setWallet(await loadWallet({ data: { token } }));
    } catch {
      /* invalid token — wallet stays hidden */
    }
  }, [loadWallet, token]);

  useEffect(() => {
    void refreshWallet();
  }, [refreshWallet]);

  const availableMethods = useMemo(() => {
    if (!catalog || !product) return [] as Method[];
    return catalog.methods.filter((m) => m.provider !== "wallet" && (m.currency === "INR" ? product.price_inr !== null : true));
  }, [catalog, product]);

  const categories = listing.categories;
  const visible = listing.cards;
  const page = listing.page;
  const nextPage = page < listing.pageCount ? page + 1 : null;

  const run = async (fn: () => Promise<void>) => {
    if(actionLock.current)return;actionLock.current=true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(customerErrorMessage(err));
    } finally {
      actionLock.current=false;setBusy(false);
    }
  };

  const goToList = () => {
    setStep("list");
    setProduct(null);
    setDraft(null);checkoutKey.current='';setCoupon(null);
    pendingStep.current = null;
    setMethod(null);
    setError(null);
    if (search.product || search.view) void navigate({ search: { brand: search.brand, category: search.category, q: search.q, sort: search.sort, page: search.page } });
  };

  const unitPrice = method
    ? method.currency === "INR" ? (product?.price_inr ?? null) : (product?.price_usdt ?? null)
    : currency === "INR" ? (product?.price_inr ?? null) : (product?.price_usdt ?? null);
  const totalCurrency: "INR" | "USDT" = method ? (method.currency === "INR" ? "INR" : "USDT") : currency === "INR" ? "INR" : "USDT";
  const total = unitPrice === null ? null : coupon && coupon.currency === totalCurrency ? coupon.total : unitPrice * quantity;
  const refLabel = method?.reference_label && !/transaction/i.test(method.reference_label) ? method.reference_label : paymentReferenceLabel(method);
  const maxUnits = Math.min(product?.max_units ?? 0, MAX_ORDER_UNITS);
  const qtyValid = !!product && validUnits(quantity, product)
    && (customQty === null || (/^\d+$/.test(customQty) && Number(customQty) === quantity));
  const changeQuantity = (next: number) => {
    if (quantity !== next) {
      setCoupon(null);
      checkoutKey.current = "";
      setQuantity(next);
    }
  };
  const walletShort = method?.provider === "wallet" && total !== null && (wallet?.balance ?? 0) < total;
  const fmtMoney = (value: number) => (totalCurrency === "INR" ? `₹${value.toFixed(2)}` : `${value.toFixed(2)} USDT`);
  const inCheckout = ["quantity", "review", "pay", "email", "done"].includes(step);
  // Checkout stays calm: seasonal snow is switched off while payment details are on screen.
  useEffect(() => {
    if (!inCheckout) return;
    document.documentElement.dataset["checkout"] = "1";
    return () => { delete document.documentElement.dataset["checkout"]; };
  }, [inCheckout]);

  const summary = product && (
    <aside className="space-y-4 lg:sticky lg:top-24">
      <Panel className="!p-5">
        <p className="eyebrow text-muted-foreground">Order summary</p>
        <div className="mt-4 flex items-center gap-3">
          <ProductLogo name={cleanProductText(product.name)} logoUrl={product.logo_url} emoji={null} size="md" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{cleanProductText(product.name)}</p>
            <p className="text-xs text-muted-foreground">{product.duration_label ?? categoryLabel(categoryOf(product.name))}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Quantity</dt>
            <dd className="font-medium tabular-nums">{quantity}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Unit price</dt>
            <dd className="font-medium tabular-nums">{unitPrice === null ? product.price_label : fmtMoney(unitPrice)}</dd>
          </div>
          {method && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="truncate text-right font-medium">{paymentDisplayName(method)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-border pt-3">
            <dt className="font-medium">Total</dt>
            <dd className="font-display text-2xl font-bold tabular-nums">
              {draft?.total != null ? `${draft.total.toFixed(2)} ${draft.currency}` : total === null ? "—" : fmtMoney(total)}
            </dd>
          </div>
        </dl>
      </Panel>
      <p className="flex items-start gap-2 px-1 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        Your order is confirmed only after the owner checks the receiving account.
      </p>
    </aside>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav
        hideCart={step !== "list"}
      />

      {/* Page header */}
      <div className="border-b border-border bg-card">
        <div className="container-page grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 py-4 sm:flex sm:justify-between sm:py-10">
          <div className="min-w-0">
            <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Button variant="ghost" type="button" onClick={goToList} className="hover:text-foreground">
                Shop
              </Button>
              {step !== "list" && (
                <>
                  <ChevronRight className="size-3" />
                  <span className="truncate text-foreground">{step === "orders" ? "My orders" : product?.name}</span>
                </>
              )}
            </nav>
            <h1 className="mt-2 flex items-center gap-2 heading-5 sm:heading-3">
              {inCheckout && <BrandIcon size={32} />}
              {step === "orders" ? "My orders" : inCheckout ? "Checkout" : step === "detail" ? "Product details" : listingHeading(search)}
            </h1>
            {step === "list" && !search.q && (
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {brand?.guide ?? (search.category
                  ? "Compare prices and availability. Open a product to check its duration, activation details and terms."
                  : "AI tools, premium software and OTT subscriptions. Compare plans, prices and availability.")}
              </p>
            )}
            {step === "list" && (
              <p className="mt-1 text-sm text-muted-foreground">
                {search.brand || search.category || search.q
                  ? `${listing.total} matching ${listing.total === 1 ? "product" : "products"}`
                  : `${listing.allCount} products · ${listing.inStock} in stock`}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row">
            {wallet && (
              <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground">
                <Wallet className="size-4" /> ${wallet.balance.toFixed(2)}
              </span>
            )}
            {step !== "list" && (
              <Button variant="ghost" type="button" onClick={goToList} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted">
                <ArrowLeft className="size-4" /> All products
              </Button>
            )}
          </div>
        </div>
      </div>

      <main id="main" className="container-page py-4 sm:py-10">
        {error && (
          <p role="alert" className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {!user && ready && step !== "list" && step !== "detail" && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4"><p className="text-sm">Sign in to place or track your website order.</p><SignInButton redirect={product ? `/shop?product=${product.id}&buy=true${search.cart ? "&cart=true" : ""}` : "/shop?view=orders"}>Sign in / Create account</SignInButton></div>}

        {/* LIST */}
        {step === "list" && (
          <div className="space-y-6">
            {!listingQ.isError && !query && category === "all" && <ProductBanner products={visible} label="Products available now" />}
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <label className="relative flex-1">
                <span className="sr-only">Search products</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  maxLength={80}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") void navigate({ search: (prev) => ({ ...prev, q: query.trim() || undefined, page: undefined }) }); }}
                  onBlur={() => { if (query.trim() !== (search.q ?? "")) void navigate({ search: (prev) => ({ ...prev, q: query.trim() || undefined, page: undefined }) }); }}
                  placeholder="Search products"
                  className="h-11 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-base shadow-soft outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
                />
              </label>
              <div className="flex gap-2">
                <select
                  value={sort}
                  onChange={(e) => void navigate({ search: (prev) => ({ ...prev, sort: e.target.value === "recommended" ? undefined : e.target.value as ListingSort, page: undefined }) })}
                  aria-label="Sort products"
                  className="h-11 flex-1 rounded-xl border border-input bg-card px-3 text-sm shadow-soft md:flex-none"
                >
                  {Object.entries(SORTS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <Button variant="ghost"
                  type="button"
                  aria-label="Refresh products"
                  onClick={() => void listingQ.refetch()}
                  className="inline-flex size-11 items-center justify-center rounded-xl border border-input bg-card shadow-soft hover:bg-muted"
                >
                  <RefreshCw className="size-4" />
                </Button>
              </div>
            </div>
            <nav aria-label="Product categories" className="flex gap-2 overflow-x-auto pb-2 sm:flex-wrap">
              {[{ id: "all", label: "All", count: listing.allCount }, ...categories].map((c) => (
                <Button key={c.id} asChild variant="ghost"
                  className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${
                    category === c.id ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:border-foreground/20"
                  }`}
                >
                  <Link
                    to="/shop"
                    search={{ category: c.id === "all" ? undefined : c.id, q: search.q, sort: search.sort }}
                    aria-current={category === c.id ? "page" : undefined}
                    preload={false}
                  >
                    {c.label}
                    <span className={`text-xs tabular-nums ${category === c.id ? "text-ink-foreground/70" : "text-muted-foreground"}`}>{c.count}</span>
                  </Link>
                </Button>
              ))}
            </nav>
            {!search.q && !search.category && listing.brands?.length > 0 && (
              <nav aria-label="Compare by brand" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-muted-foreground">Compare by brand</span>
                {listing.brands.map((b) => (
                  <Link key={b.id} to="/shop" search={{ brand: b.id }} preload={false}
                    aria-current={brand?.id === b.id ? "page" : undefined}
                    className="inline-flex min-h-9 items-center font-medium underline-offset-4 hover:underline aria-[current=page]:underline">
                    {b.label}
                  </Link>
                ))}
              </nav>
            )}
            {listingQ.isError ? (
              <p role="alert" className="body-5 text-destructive">Products could not be refreshed. <Button variant="link" onClick={() => void listingQ.refetch()}>Try again</Button></p>
            ) : null}
            {listingQ.isError ? null : listing.outOfRange ? (
              <p role="alert" className="body-5">This page is no longer available. <Link to="/shop" className="underline">Back to the shop</Link></p>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                <PackageOpen className="size-10 text-muted-foreground" />
                <p className="mt-4 font-semibold">No products match your search</p>
                <p className="mt-1 text-sm text-muted-foreground">Try another name or clear the filters.</p>
                <Button variant="ghost"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    void navigate({ search: {} });
                  }}
                  className={`${btnGhost} mt-6`}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[112.5rem]:grid-cols-6">
                {visible.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}

              </div>
            )}
            {!listingQ.isError && listing.total > 0 && <nav aria-label="Product pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              {page > 1 ? <Link to="/shop" search={{ brand: search.brand, category: search.category, q: search.q, sort: search.sort, page: page === 2 ? undefined : page - 1 }} className={btnGhost} rel="prev">Previous page</Link> : <span />}
              <span className="caption-2 text-muted-foreground">Page {page} of {listing.pageCount} · {listing.total} matching products</span>
              {nextPage ? <Link to="/shop" search={{ brand: search.brand, category: search.category, q: search.q, sort: search.sort, page: nextPage }} className={btnGhost} rel="next">Next page</Link> : <span />}
            </nav>}
          </div>
        )}

        {/* DETAIL */}
        {step === "detail" && product && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.25fr_1fr]">
            <div className="space-y-6">
              <div className="relative hidden aspect-[16/10] items-center justify-center overflow-hidden rounded-3xl border border-border bg-muted sm:flex">
                {product.image_url ? (
                  <img src={product.image_url} alt={`${product.name} product image`} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <>
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,var(--color-accent),transparent_65%)]" />
                    <ProductLogo name={cleanProductText(product.name)} logoUrl={product.logo_url} emoji={null} size="xl" />
                  </>
                )}
              </div>
              {(product.description || product.features.length > 0) && (
                <Panel>
                  <h2 className="text-lg font-semibold">About this product</h2>
                  {product.description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{cleanProductText(product.description)}</p>}
                  {product.features.length > 0 && (
                    <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      {product.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-sm">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                          {cleanProductText(feature)}
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              )}
            </div>
            <aside className="order-first lg:order-none lg:sticky lg:top-24 lg:self-start">
              <Panel>
                <div className="flex items-center justify-between gap-3">
                  <span className="eyebrow text-muted-foreground">{categoryLabel(categoryOf(product.name))}</span>
                  <StockPill product={product} />
                </div>
                <h2 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">{cleanProductText(product.name)}</h2>
                {product.short_description && <p className="mt-2 text-sm text-muted-foreground">{cleanProductText(product.short_description)}</p>}
                <div className="mt-6 border-y border-border py-5">
                  <PriceTag product={product} size="lg" />
                  {product.duration_label && <p className="mt-1 text-sm text-muted-foreground">{product.duration_label}</p>}
                  {product.stock_label.includes("available") && <p className="mt-1 text-xs text-muted-foreground">{product.stock_label}</p>}
                </div>
                {product.credits_per_interval !== null && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Includes {product.credits_per_interval} credits every {product.renewal_interval ?? "month"}.
                  </p>
                )}
                <div className="mt-6 flex flex-col gap-2">
                  {product.purchasable ? (
                    <Button variant="ghost" type="button" disabled={!ready} onClick={() => enterCheckout("quantity")} className={`${btnPrimary} h-12 w-full`}>
                      Buy now
                    </Button>
                  ) : (
                    <span className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-muted text-sm font-medium text-muted-foreground">
                      {product.stock_label.toLowerCase().includes("out of stock") ? "Out of stock" : "Purchase unavailable"}
                    </span>
                  )}
                  <Button variant="ghost" type="button" onClick={goToList} className={`${btnGhost} w-full`}>
                    Continue shopping
                  </Button>
                </div>
                <ul className="mt-6 space-y-3 text-sm">
                  <li className="flex items-start gap-3">
                    <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="text-muted-foreground">Access details are emailed after the owner confirms your payment.</span>
                  </li>
                  {availableMethods.length > 0 && (
                    <li className="flex items-start gap-3">
                      <Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="text-muted-foreground">Pay with {availableMethods.map(paymentDisplayName).join(", ")}.</span>
                    </li>
                  )}
                </ul>
                {product.terms && <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">{product.terms}</p>}
              </Panel>
            </aside>
          </div>
        )}

        {/* CHECKOUT */}
        {inCheckout && product && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
            <div className="min-w-0">
              <Stepper step={step} />

              {step === "quantity" && (
                <Panel>
                  <h2 className="text-xl font-semibold">Select Quantity</h2>
                  <dl className="mt-4 space-y-2 rounded-xl border border-border bg-muted/40 p-4 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Product</dt>
                      <dd className="min-w-0 truncate text-right font-semibold">{cleanProductText(product.name)}</dd>
                    </div>
                    {product.duration_label && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Plan</dt>
                        <dd className="min-w-0 truncate text-right font-medium">{product.duration_label}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Unit price</dt>
                      <dd className="font-medium tabular-nums">{unitPrice === null ? product.price_label : fmtMoney(unitPrice)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Order limit</dt>
                      <dd className="font-semibold tabular-nums">
                        {maxUnits}
                        {product.min_units > 1 ? <span className="font-normal text-muted-foreground"> · minimum {product.min_units}</span> : null}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {QUANTITY_PICKS.map((n) => {
                      const allowed = validUnits(n, product);
                      const picked = customQty === null && quantity === n;
                      return (
                        <Button variant="ghost"
                          key={n}
                          type="button"
                          disabled={!allowed}
                          aria-pressed={picked}
                          onClick={() => { changeQuantity(n); setCustomQty(null); }}
                          className={`h-12 rounded-lg border text-base font-semibold tabular-nums ${picked ? "border-ink bg-ink text-ink-foreground hover:bg-ink hover:text-ink-foreground" : "border-border hover:bg-muted"}`}
                        >
                          {n}×
                        </Button>
                      );
                    })}
                    <Button variant="ghost"
                      type="button"
                      aria-pressed={customQty !== null}
                      onClick={() => setCustomQty(String(quantity))}
                      className={`col-span-3 h-12 gap-2 rounded-lg border text-base font-semibold ${customQty !== null ? "border-ink bg-ink text-ink-foreground hover:bg-ink hover:text-ink-foreground" : "border-border hover:bg-muted"}`}
                    >
                      <Pencil className="size-4" /> Custom Quantity
                    </Button>
                  </div>
                  {customQty !== null && (
                    <label className="mt-4 block text-sm font-medium">
                      Type your quantity ({product.min_units}–{maxUnits})
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label="Quantity"
                        autoFocus
                        min={product.min_units}
                        max={maxUnits}
                        value={customQty}
                        onChange={(event) => {
                          setCustomQty(event.target.value);
                          const next = Number(event.target.value);
                          if (/^\d+$/.test(event.target.value) && validUnits(next, product)) changeQuantity(next);
                        }}
                        onKeyDown={(event) => { if (event.key === "Enter" && qtyValid) enterCheckout("review"); }}
                        className="mt-1.5 h-12 w-full rounded-xl border border-input bg-card text-center font-display text-xl font-bold tabular-nums"
                      />
                      {!qtyValid && <span role="alert" className="mt-1.5 block text-xs font-normal text-destructive">Enter a whole number from {product.min_units} to {maxUnits}.</span>}
                    </label>
                  )}
                  <dl className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Selected quantity</dt>
                      <dd data-testid="selected-quantity" className="font-semibold tabular-nums">{qtyValid ? quantity : "—"}</dd>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <dt className="font-medium">Total</dt>
                      <dd data-testid="quantity-total" className="font-display text-xl font-bold tabular-nums">{!qtyValid || unitPrice === null ? "—" : fmtMoney(unitPrice * quantity)}</dd>
                    </div>
                  </dl>
                  <div className="mt-8 flex flex-wrap gap-2">
                    <Button variant="ghost" type="button" disabled={!qtyValid} onClick={() => enterCheckout("review")} className={btnPrimary}>
                      Continue
                    </Button>
                    <Button variant="ghost" type="button" onClick={() => setStep("detail")} className={btnGhost}>
                      Back
                    </Button>
                  </div>
                </Panel>
              )}

              {step === "review" && signedIn && (
                <Panel>
                  <h2 className="text-xl font-semibold">Choose a payment method</h2>
                  <div className="mt-5 grid gap-2.5">
                    {availableMethods.map((m) => (
                      <Button variant="ghost"
                        key={m.id}
                        type="button"
                        onClick={() => { if (method?.id !== m.id) { checkoutKey.current = ""; setCoupon(null); } setMethod(m); }}
                        className={`flex h-auto w-full min-w-0 items-start justify-between gap-3 whitespace-normal rounded-xl border px-4 py-3.5 text-left text-sm transition ${
                          method?.id === m.id ? "border-primary bg-accent ring-1 ring-primary" : "border-border hover:bg-muted"
                        }`}
                      >
                        <span className="flex min-w-0 items-start gap-3">
                          <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${method?.id === m.id ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
                            {method?.id === m.id && <Check className="size-3" />}
                          </span>
                          <span className="min-w-0 break-words font-medium">
                            {paymentDisplayName(m)}
                            {m.provider !== "upi" && m.network ? <span className="text-muted-foreground"> · {m.network}</span> : null}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {m.provider === "wallet" ? `Balance $${(wallet?.balance ?? 0).toFixed(2)}` : m.currency === "INR" ? "INR" : m.currency}
                        </span>
                      </Button>
                    ))}
                  </div>
                  {method && <CouponBox productId={product.id} quantity={quantity} currency={totalCurrency} applied={coupon} onChange={(c)=>{setCoupon(c);checkoutKey.current='';}} disabled={busy} />}
                  {walletShort && <p className="mt-3 text-xs text-destructive">Your wallet balance is not enough for this order. Ask support to add funds.</p>}
                  {catalog?.methods.some((m) => m.currency === "INR") && product.price_inr === null && (
                    <p className="mt-3 text-xs text-muted-foreground">UPI is unavailable for this product until an INR price is configured.</p>
                  )}
                  <div data-robot-avoid="order" className="mt-8 flex flex-wrap gap-2">
                    <Button variant="ghost"
                      type="button"
                      disabled={busy || !method || !user || walletShort || !product.purchasable || !qtyValid}
                      onClick={() =>
                        void run(async () => {
                          if (!method) return;
                          checkoutKey.current ||= crypto.randomUUID();
                          const order = await place({
                            data: { productId: product.id, quantity, paymentMethodId: method.id, checkoutKey:checkoutKey.current, ...(coupon ? { couponCode: coupon.code } : {}) },
                          });
                          if (search.cart) consumeCartLine(product.id, quantity);
                          setDraft(order);
                          if (method?.provider === "wallet") {
                            await refreshWallet();
                            await refreshOrders();
                            setStep("email");
                          } else {
                            setStep("pay");
                          }
                        })
                      }
                      className={btnPrimary}
                    >
                      {busy ? "Creating order…" : "Continue to payment"}
                    </Button>
                    <Button variant="ghost" type="button" onClick={() => setStep("quantity")} className={btnGhost}>
                      Back
                    </Button>
                    <Button variant="ghost" type="button" onClick={goToList} className="inline-flex h-11 items-center px-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                      Cancel
                    </Button>
                  </div>
                </Panel>
              )}

              {step === "pay" && draft && (
                <Panel>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold">Send your payment</h2>
                    <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs">{draft.order_number}</span>
                  </div>
                  <dl className="mt-5 divide-y divide-border rounded-xl border border-border">
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <dt className="text-sm text-muted-foreground">Amount</dt>
                      <dd className="flex items-center gap-2 font-display text-lg font-bold tabular-nums">
                        {draft.total?.toFixed(2)} {draft.currency}
                        <Copy value={`${draft.total?.toFixed(2)}`} label="Copy" />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <dt className="text-sm text-muted-foreground">Method</dt>
                      <dd className="text-sm font-medium">
                        {method ? paymentDisplayName(method) : draft.payment_method_name}
                        {method?.provider !== "upi" && draft.payment_network ? ` · ${draft.payment_network}` : ""}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <dt className="text-sm text-muted-foreground">{method?.recipient_label ?? "Recipient"}</dt>
                      <dd className="flex items-center gap-2">
                        <span className="break-all font-mono text-xs">{draft.payment_recipient}</span>
                        <Copy value={draft.payment_recipient ?? ""} label="Copy" />
                      </dd>
                    </div>
                  </dl>
                  {method?.instructions && <p className="mt-4 text-sm text-muted-foreground">{method.instructions}</p>}
                  {method?.provider === "upi" && draft.payment_recipient && draft.total ? (
                    <UpiQr upiId={draft.payment_recipient} name={method.account_name} amount={draft.total} note={draft.order_number} />
                  ) : null}
                  {method?.provider === "binance_id" && draft.payment_recipient && draft.total ? (
                    <BinanceQr recipient={draft.payment_recipient} amount={draft.total} currency={draft.currency} />
                  ) : null}
                  <div className="mt-6 grid gap-4">
                    <label className="block text-sm font-medium">
                      {refLabel}
                      <input value={reference} maxLength={200} onChange={(event) => setReference(event.target.value)} className={field} placeholder={`Paste your ${refLabel}`} />
                    </label>
                    <ProofUpload value={proof} onChange={setProof} disabled={busy} />
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">
                    Both the {refLabel} and the screenshot are required. They are supporting evidence only. Your order is confirmed after the owner checks the receiving account.
                  </p>
                  <div data-robot-avoid="pay" className="mt-6 flex flex-wrap gap-2">
                    <Button variant="ghost"
                      type="button"
                      disabled={busy || reference.trim().length < 6 || reference.trim().length>200 || !proof}
                      onClick={() =>
                        void run(async () => {
                          if (!proof) throw new Error("Upload your payment screenshot.");
                          const result = await submit({ data: { orderId: draft.id, reference, proofBase64: proof.base64 } });
                          setSubmittedAt(result.submittedAt);
                          setProof(null);
                          const needsEmail = (await loadOrders({ data: undefined }).catch(() => [])).find((o) => o.id === draft.id)?.status === "awaiting_email";
                          setStep(needsEmail ? "email" : "done");
                          void refreshOrders();
                        })
                      }
                      className={btnPrimary}
                    >
                      {busy ? "Submitting…" : "Submit payment"}
                    </Button>
                    <Button variant="ghost"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await cancel({ data: { orderId: draft.id } });
                          setDraft(null);
                          setStep("list");
                        })
                      }
                      className={btnGhost}
                    >
                      Cancel order
                    </Button>
                  </div>
                </Panel>
              )}

              {step === "email" && draft && (
                <Panel>
                  <h2 className="text-xl font-semibold">Where should we deliver?</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Enter the email address for your activation link or product access.</p>
                  {quantity > 1 && (
                    <p className="mt-2 text-xs text-muted-foreground">For {quantity} units you can use one email, or {quantity} emails separated by commas.</p>
                  )}
                  <label className="mt-5 block text-sm font-medium">
                    Delivery email
                    <input value={emails} onChange={(event) => setEmails(event.target.value)} className={field} placeholder="you@example.com" />
                  </label>
                  {emails && !validDeliveryEmails(emails,quantity) && <p role="alert" className="mt-2 text-xs text-destructive">Enter one valid email, or {quantity} emails separated by commas.</p>}
                  <Button variant="ghost"
                    type="button"
                    disabled={busy || !validDeliveryEmails(emails,quantity)}
                    onClick={() =>
                      void run(async () => {
                        if(!validDeliveryEmails(emails,quantity))throw new Error("Enter a valid email address, or one address per unit.");
                        const result = await confirmEmails({ data: { orderId: draft.id, emails } });
                        setEmailSummary(result.emails.join(", "));
                        setStep("done");
                        void refreshOrders();
                      })
                    }
                    data-robot-avoid="email" className={`${btnPrimary} mt-6`}
                  >
                    {busy ? "Processing…" : "Confirm email"}
                  </Button>
                </Panel>
              )}

              {step === "done" && draft && (
                <Panel>
                  <span data-foxy-done hidden />
                  <span className="flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
                    <CheckCircle2 className="size-6" />
                  </span>
                  <h2 className="mt-5 text-2xl font-semibold">✓ Thank you for your purchase!</h2>
                  <StoreInstallCard className="mt-4" />
                  <p className="mt-2 text-sm text-muted-foreground">Your payment is under review. Please wait up to 30 minutes.</p>
                  <p className="mt-1 text-sm text-muted-foreground">Your product will be delivered after approval.</p>
                  {submittedAt && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3">
                      <span className="text-sm font-medium">Under review</span>
                      <ReviewCountdown submittedAt={submittedAt} className="text-lg font-semibold text-primary" />
                    </div>
                  )}
                  <dl className="mt-4 grid gap-3 rounded-xl bg-muted p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Order ID</dt>
                      <dd className="font-mono">{draft.order_number}</dd>
                    </div>
                    {emailSummary && (
                      <div>
                        <dt className="text-xs text-muted-foreground">Delivery email</dt>
                        <dd className="break-all">{emailSummary}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="mt-6 flex flex-wrap gap-2">
                    <Button variant="ghost" type="button" onClick={() => { setStep("orders"); void refreshOrders(); }} className={btnPrimary}>
                      <Receipt className="size-4" /> Track my order
                    </Button>
                    <Button variant="ghost" type="button" onClick={goToList} className={btnGhost}>
                      Back to shop
                    </Button>
                  </div>
                </Panel>
              )}
            </div>
            {summary}
          </div>
        )}

        {/* ORDERS */}
        {step === "orders" && (
          <div className="mx-auto max-w-3xl space-y-3">
            {orders.some(order => order.status === "delivered") && <StoreInstallCard />}
            
            {ordersError && <div role="alert" className="text-destructive text-sm">{ordersError} <Button variant="outline" onClick={()=>void refreshOrders()}>Try again</Button></div>}
            {ordersLoading && [1,2,3].map(i=><div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />)}
            {user && !ordersLoading && !ordersError && orders.length === 0 && (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                <Receipt className="size-10 text-muted-foreground" />
                <p className="mt-4 font-semibold">No orders yet</p>
                <Button variant="ghost" type="button" onClick={goToList} className={`${btnGhost} mt-6`}>
                  Start shopping
                </Button>
              </div>
            )}
            {user && <div className="flex items-center gap-2"><Button variant="outline" disabled={ordersLoading||orderPage===1} onClick={()=>setOrderPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {orderPage}</span><Button variant="outline" disabled={ordersLoading||orders.length<50} onClick={()=>setOrderPage(p=>p+1)}>Next</Button></div>}
            {orders.map((order) => (
              <article key={order.id} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-medium">{order.order_number}</span>
                  <StatusPill status={order.status} />
                </div>
                <p className="mt-3 font-medium">{order.items.map((item) => `${item.product_name} ×${item.quantity}`).join(", ")}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {order.currency === "XTR" ? `${order.stars_total ?? 0} Stars` : `${order.total?.toFixed(2) ?? "—"} ${order.currency}`} ·{" "}
                  {order.payment_method_name ?? "—"}
                </p>
                {["under_review", "awaiting_email"].includes(order.status) && order.submitted_at && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    Payment under review · <ReviewCountdown submittedAt={order.submitted_at} className="font-semibold text-primary" />
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">Ordered: {new Date(order.created_at).toLocaleString()}</p>
                {order.status==='delivered' && order.delivered_at && <p className="mt-1 text-xs text-success">Delivered: {new Date(order.delivered_at).toLocaleString()}</p>}
                {order.delivery_emails && <p className="mt-1 text-xs text-muted-foreground">Email: {order.delivery_emails}</p>}
                {order.info_request && <p className="mt-2 text-xs text-warning-foreground">More info needed: {order.info_request}</p>}
                {order.reject_reason && <p className="mt-2 text-xs text-destructive">Reason: {order.reject_reason}</p>}
                {order.fulfillment.map((content) => (
                  <p key={content} className="mt-3 whitespace-pre-line rounded-xl border border-success/30 bg-success/5 p-3 text-sm">
                    {content}
                  </p>
                ))}
              </article>
            ))}
          </div>
        )}
      </main>
      <SiteFooter paymentMethods={(product ? availableMethods : catalog?.methods)?.filter(m => m.provider !== "wallet").map(paymentDisplayName)} />
    </div>
  );
}
