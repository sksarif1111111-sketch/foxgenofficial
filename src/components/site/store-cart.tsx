import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, ShoppingCart, Trash } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { shopCatalog, type ShopCatalog } from "@/lib/shop.functions";
import { cleanProductText } from "@/lib/product-content";
import { cartItems, removeCartLine, serverCart, setCartUnits, subscribeCart, validUnits } from "@/lib/store-cart";
import { MAX_ORDER_UNITS } from "@/lib/telegram-marketplace.policy";
import { useCurrency } from "./currency-provider";
import { ProductLogo } from "./product-logo";
import { CartCheckout, type CartDraft } from "./cart-checkout";

type Product = ShopCatalog["products"][number];
const openCart = "foxy:open-cart";

export function AddToCart({ product, compact = false }: { product: Pick<Product, "id" | "name" | "purchasable" | "min_units" | "max_units">; compact?: boolean }) {
  const name = cleanProductText(product.name);
  return (
    <Button type="button" variant="outline" disabled={!product.purchasable || !validUnits(product.min_units, product)}
      className={compact ? "size-11 shrink-0 px-0" : "h-12 min-w-0 gap-1.5 rounded-lg px-2"}
      aria-label={"Add to cart · " + name} title="Add to cart"
      onClick={() => {
        const existing = cartItems().find(line => line.id === product.id);
        // Repeated taps open the existing line instead of silently increasing the order.
        if (!existing) setCartUnits(product, product.min_units);
        window.dispatchEvent(new Event(openCart));
      }}>
      <ShoppingCart size={19} aria-hidden="true" />{!compact && "Add to cart"}
    </Button>
  );
}

export function CartButton() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CartDraft | null>(null);
  const lines = useSyncExternalStore(subscribeCart, cartItems, serverCart);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(openCart, show);
    return () => window.removeEventListener(openCart, show);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={"Shopping cart, " + count + (count === 1 ? " item" : " items")}
          className="relative inline-flex size-11 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          <ShoppingCart size={22} />
          {count > 0 && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-[11px] font-semibold leading-4 text-primary-foreground">{count > 99 ? "99+" : count}</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="store-dialog z-[151] gap-3" overlayClassName="store-dialog-overlay z-[150]">
        <DialogTitle className="heading-6 pr-10">Your cart</DialogTitle>
        <DialogDescription className="body-6">
          {draft ? "All products share this order and one payment." : count ? "Adjust quantities, then check out all products together with one payment." : "Your cart is empty."}
        </DialogDescription>
        {(count > 0 || draft) && <CartContents close={() => setOpen(false)} draft={draft} setDraft={setDraft} />}
        <Button variant="outline" className="h-11" onClick={() => setOpen(false)}>Continue shopping</Button>
      </DialogContent>
    </Dialog>
  );
}

function CartContents({ close, draft, setDraft }: { close: () => void; draft: CartDraft | null; setDraft: (value: CartDraft | null) => void }) {
  const lines = useSyncExternalStore(subscribeCart, cartItems, serverCart);
  const load = useServerFn(shopCatalog);
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["cart-catalog"], queryFn: () => load({ data: undefined }),
    refetchOnMount: "always", retry: 1,
  });
  if (isError) return <div role="alert" className="body-6">Could not check availability. <Button variant="link" onClick={() => void refetch()}>Retry</Button></div>;
  if (!data) return <p role="status" className="body-6 py-4">Checking prices and stock…</p>;
  return (
    <div className="space-y-4">
    {!draft && <ul className="divide-y divide-border border-y border-border">
      {lines.map(line => {
        const product = data.products.find(p => p.id === line.id);
        const name = product ? cleanProductText(product.name) : "Product no longer listed";
        return <li key={line.id} className="py-4" data-testid="cart-line">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="flex min-w-0 items-start gap-2">
            {product && <ProductLogo name={name} logoUrl={product.logo_url} emoji={null} size="sm" />}
            <div className="min-w-0 flex-1"><h3 className="title-3 break-words">{name}</h3>
            {product?.purchasable && validUnits(product.min_units, product)
              ? <CartOrder product={product} quantity={line.quantity} />
              : <p className="body-6 text-muted-foreground">Quantity {line.quantity} · Unavailable</p>}
            </div></div>
            <Button variant="ghost" className="size-11 shrink-0 p-0" aria-label={"Remove " + name} onClick={() => removeCartLine(line.id)}><Trash size={18} /></Button>
          </div>
        </li>;
      })}
    </ul>}
    <CartCheckout catalog={data} lines={lines} checking={isFetching} draft={draft} setDraft={setDraft} close={close} />
    </div>
  );
}

function CartOrder({ product, quantity }: { product: Product; quantity: number }) {
  const { currency, priceParts } = useCurrency();
  const unit = priceParts(product, currency)?.primary;
  const valid = validUnits(quantity, product);
  const min = product.min_units;
  const max = Math.min(product.max_units, MAX_ORDER_UNITS);
  const subtotal = valid && priceParts({
    ...product,
    price_usdt: product.price_usdt === null ? null : product.price_usdt * quantity,
    price_inr: product.price_inr === null ? null : product.price_inr * quantity,
  }, currency)?.primary;
  const name = cleanProductText(product.name);
  return <>
    <div data-robot-avoid="" className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label={"Quantity for " + name} className="inline-flex items-center rounded-lg border border-border">
        <Button variant="ghost" className="size-11 p-0" disabled={quantity <= min} aria-label={"Decrease " + name} onClick={() => setCartUnits(product, Math.min(max, quantity - 1))}><Minus size={16} /></Button>
        <output className="title-3 min-w-8 text-center tabular-nums">{quantity}</output>
        <Button variant="ghost" className="size-11 p-0" disabled={quantity >= max} aria-label={"Increase " + name} onClick={() => setCartUnits(product, Math.max(min, quantity + 1))}><Plus size={16} /></Button>
      </div>
      <div className="text-right">
        {subtotal && <p className="title-2 tabular-nums" aria-live="polite">{subtotal}</p>}
        {unit && <p className="caption-3 text-muted-foreground">{unit} each</p>}
      </div>
    </div>
    {!valid && <p role="alert" className="body-6 text-destructive">Availability changed. Choose {min}–{max} units.</p>}

  </>;
}
