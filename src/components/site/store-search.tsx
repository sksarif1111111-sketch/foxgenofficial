import { useEffect, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { useNavigate } from "@tanstack/react-router";

/** A short route back to the search field once it has scrolled out of reach. */
export function SearchShortcut() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const field = document.getElementById("store-query");
    if (!field || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setShow(!!entry && !entry.isIntersecting && entry.boundingClientRect.top < 80);
    }, { rootMargin: "-80px 0px 0px" });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label="Go to product search"
      className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: "instant" });
        document.getElementById("store-query")?.focus({ preventScroll: true });
      }}>
      <MagnifyingGlass size={20} />
    </button>
  );
}

export function StoreSearch() {
  const navigate = useNavigate();
  return (
    <div className="container-page relative z-10 pt-4 pb-2">
      <form role="search" action="/shop" className="mx-auto flex max-w-3xl items-center rounded-xl border border-border bg-card p-1 shadow-soft focus-within:ring-2 focus-within:ring-ring"
        onSubmit={event => {
          event.preventDefault();
          const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
          void navigate({ to: "/shop", search: { q: q || undefined } });
        }}>
        <input id="store-query" type="search" name="q" aria-label="Search products" maxLength={80}
          placeholder="Search products"
          className="text-base h-11 min-w-0 flex-1 bg-transparent px-3 text-foreground outline-none placeholder:text-muted-foreground" />
        <button type="submit" className="button-sm flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring" aria-label="Search">
          <MagnifyingGlass size={19} weight="bold" /><span className="hidden sm:inline">Search</span>
        </button>
      </form>
    </div>
  );
}
