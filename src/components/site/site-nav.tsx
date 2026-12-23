import { useCustomerSession } from "@/components/site/customer-session";
import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ShoppingBagOpen, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { AdminAccessDialog } from "@/components/admin/admin-access-form";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { AssistantRobot } from "@/components/site/assistant-robot";
import { openAssistant } from "@/lib/assistant-events";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { SignInButton } from "@/components/site/customer-auth-dialog";
import { SeasonBar, useSeasonOffer } from "@/components/site/season";
import { StoreAppMenu, StoreInstallButton } from "@/components/site/store-install";

import { CartButton } from "./store-cart";
import { SearchShortcut, StoreSearch } from "./store-search";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/hub", label: "Free rewards" },
  { to: "/tutorials", label: "Tutorials" },
  { to: "/support", label: "Support" },
] as const;

const MORE = [
  { to: "/offers", label: "Latest offers" },
  { to: "/account", label: "My account" },
  { to: "/extension", label: "FoxGEN Pro extension" },
] as const;

const ease = "ease-[cubic-bezier(0.22,1,0.36,1)]";

export function BrandMark({ compact = false, tone = "default" }: { compact?: boolean; tone?: "default" | "inverse" }) {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${BRAND.name} home`}>
      <BrandIcon size={40} priority />
      {!compact && (
        <span className={`shrink-0 font-semibold uppercase tracking-tight sm:text-lg sm:leading-none xl:text-xl ${tone === "inverse" ? "whitespace-nowrap text-lg leading-none" : "whitespace-pre text-base leading-tight sm:whitespace-normal"}`}>{tone === "inverse" ? BRAND.name : BRAND.name.replace(" ", "\n")}</span>
      )}
    </Link>
  );
}

/** Primary call to action used everywhere: jumps to the live offers on Home. */
const TONES = {
  primary: "rounded-full bg-primary px-3 py-2 text-primary-foreground hover:bg-primary/90",
  navy: "rounded-xl bg-navy px-4 py-2 text-navy-foreground hover:bg-navy/90",
  glow: "btn-glow rounded-xl px-6 py-3",
} as const;

export function BuyNowLink({ className = "", children = "Buy now", onClick, tone = "primary" }: { className?: string; children?: ReactNode; onClick?: () => void; tone?: keyof typeof TONES }) {
  return (
    <Link
      to="/"
      hash="offers"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 transition duration-300 ${ease} active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${TONES[tone]} ${className}`}
    >
      {children}
    </Link>
  );
}

function MenuToggle({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls="mobile-menu"
      className="relative inline-flex size-10 items-center justify-center rounded-full transition duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
    >
      <span className={`absolute h-0.5 w-4 rounded-full bg-foreground transition-transform duration-500 ${ease} ${open ? "rotate-45" : "-translate-y-1"}`} />
      <span className={`absolute h-0.5 w-4 rounded-full bg-foreground transition-transform duration-500 ${ease} ${open ? "-rotate-45" : "translate-y-1"}`} />
    </button>
  );
}

/** Compact floating navigation (skill B7) with a full height mobile panel. */
export function SiteNav({ right, announcement: pageAnnouncement, hideCart = false }: { hideCart?: boolean; right?: ReactNode; announcement?: ReactNode }) {
  // One bar at most: a page's own campaign bar wins over the seasonal one.
  const season = useSeasonOffer();
  const announcement = pageAnnouncement ?? (season ? <SeasonBar offer={season} /> : undefined);
  const { user } = useCustomerSession();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [open, setOpen] = useState(false);
  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isProduct = pathname.startsWith("/product/");
  const mobileItems = [...LINKS.slice(0, 2), { to: "/shop", label: "Search products" } as const, ...LINKS.slice(2), ...MORE];

  return (
    <>
      <a href="#main" className="sr-only z-[60] rounded-lg bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50">
        {announcement && <div className="pointer-events-auto">{announcement}</div>}
        <div className="flex justify-center px-2 pt-4 min-[375px]:px-4">
        <nav
          aria-label="Main"
          className="site-nav-bar pointer-events-auto relative grid w-full max-w-6xl 2xl:max-w-[calc(var(--page-max)_-_4rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border/80 bg-card/85 py-2 pl-3 pr-2 shadow-lift backdrop-blur-xl animate-fade-up sm:flex sm:gap-2 sm:pl-4 xl:gap-4"
        >
          {season && (
            <svg aria-hidden="true" data-testid="nav-santa-hat" className="nav-santa-hat" viewBox="0 0 72 54">
              <path className="nav-hat-cloth" d="M9 42C13 23 22 4 39 5c13 0 23 11 23 25l-9 1c-1-10-6-13-11-12 3 7 7 15 8 23Z" />
              <path className="nav-hat-fold" d="M39 6c-7 9-10 19-9 35h20c-1-8-5-16-8-23 6-2 11 4 11 12l9-1C60 14 52 6 39 6Z" />
              <path className="nav-hat-shine" d="M18 32c4-11 9-18 15-21" />
              <path className="nav-hat-trim" d="M9 43c14-3 27-3 41 0" />
              <circle className="nav-hat-pom" cx="59" cy="33" r="7" />
            </svg>
          )}
          <BrandMark />
          <ul className="mx-auto hidden items-center gap-0.5 lg:flex">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  aria-current={isActive(l.to) ? "page" : undefined}
                  className={`title-4 rounded-full px-3 py-2 transition duration-300 ${ease} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive(l.to) ? "bg-accent text-accent-foreground" : "text-foreground/75 hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-1 lg:ml-0">
            {!open && (isProduct || pathname === "/") && <div className="hidden sm:block"><SearchShortcut /></div>}
            {right}
            {!hideCart && <CartButton />}
            <div className="hidden items-center sm:flex"><ThemeToggle /></div>
            <Link to="/account" aria-label="My account" title="My account" className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><UserCircle size={22}/></Link>
            {pathname !== "/shop" && <BuyNowLink tone="navy" className="button-sm whitespace-nowrap px-4 max-xl:hidden">
              <ShoppingBagOpen size={16} weight="bold" aria-hidden="true" /> {isProduct ? "Browse products" : "Buy now"}
            </BuyNowLink>}
            <MenuToggle open={open} onClick={() => setOpen((v) => !v)} />
            <StoreAppMenu />
          </div>
        </nav>
        </div>
      </header>
      {announcement && <div aria-hidden="true" className="h-9" />}
      <div aria-hidden="true" className="h-20" />

      {(isProduct || pathname === "/") && <StoreSearch />}

      {/* Full height mobile panel */}
      <div
        id="mobile-menu"
        aria-hidden={!open}
        inert={!open}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={`fixed inset-0 z-40 bg-background/95 backdrop-blur-2xl transition-opacity duration-300 ${ease} lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <div className={`flex h-full flex-col overflow-y-auto px-6 pb-8 ${announcement ? "pt-32" : "pt-24"}`}>
          <ul className="flex flex-col gap-1">
            {mobileItems.map((l, i) => (
              <li
                key={l.label}
                className={`transition duration-500 ${ease} ${open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
                style={{ transitionDelay: open ? `${Math.min(i * 60, 400)}ms` : "0ms" }}
              >
                <Link
                  to={l.to}
                  tabIndex={open ? 0 : -1}
                  aria-current={isActive(l.to) && l.label !== "Search products" ? "page" : undefined}
                  className={`heading-5 flex items-center justify-between rounded-xl px-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isActive(l.to) ? "bg-muted" : "hover:bg-muted/70"}`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li className={`transition duration-500 ${ease} ${open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`} style={{ transitionDelay: open ? "400ms" : "0ms" }}>
              <Link
                to="/shop"
                search={{ view: "orders" }}
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                className="heading-5 flex items-center justify-between rounded-xl px-3 py-3 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                My orders
              </Link>
            </li>
          </ul>
          <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              openAssistant();
            }}
            className={`heading-5 mt-1 flex items-center justify-between rounded-xl px-3 py-3 text-left transition duration-500 ${ease} hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
          >
            Ask Foxy AI
          </button>
          <div inert={!open} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 sm:hidden">
            <span className="title-3 min-w-0">Light or dark</span>
            <span className="flex shrink-0 items-center gap-2"><ThemeToggle /></span>
          </div>
          <div className="mt-auto flex flex-col gap-3 pt-8">
            <div onClick={() => setOpen(false)}><StoreInstallButton className="w-full" /></div>
            {!user && <SignInButton variant="outline" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}><UserCircle size={18}/>Sign in / Create account</SignInButton>}
            <BuyNowLink className="button-md w-full py-3" onClick={() => setOpen(false)}>
              <ShoppingBagOpen size={18} weight="bold" /> {isProduct ? "Browse products" : "Buy now"}
            </BuyNowLink>
            <AdminAccessDialog
              trigger={
                <button type="button" tabIndex={open ? 0 : -1} className="caption-1 rounded-full px-3 py-2 text-muted-foreground hover:bg-muted">
                  Admin access
                </button>
              }
            />
          </div>
        </div>
      </div>

      {/* Stays mounted while the menu is open so an open chat keeps its place. */}
      <div className={open ? "hidden" : undefined}>
        <AssistantRobot />
      </div>
    </>
  );
}
