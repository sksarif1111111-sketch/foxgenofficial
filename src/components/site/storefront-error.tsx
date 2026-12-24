import { Link, useRouter } from "@tanstack/react-router";
import { SiteNav } from "./site-nav";
import { SiteFooter } from "./site-footer";
import { Button } from "@/components/ui/button";

export function StorefrontError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return <div className="min-h-screen bg-background"><SiteNav /><main id="main" className="container-page py-16">
    <h1 className="heading-5">Products could not be loaded</h1>
    <p role="alert" className="body-5 mt-4 text-muted-foreground">The store is temporarily unavailable. This does not mean the products are sold out.</p>
    <Button className="mt-6" onClick={() => { void router.invalidate().then(reset); }}>Try again</Button>
  </main><SiteFooter /></div>;
}

export function StorefrontMissing() {
  return <div className="min-h-screen bg-background"><SiteNav /><main id="main" className="container-page py-16">
    <h1 className="heading-5">This product page isn't available</h1>
    <p className="body-5 mt-4 text-muted-foreground">This page is outside the current catalogue. Browse the available products instead.</p>
    <Button asChild className="mt-6"><Link to="/shop">Back to the shop</Link></Button>
  </main><SiteFooter /></div>;
}
