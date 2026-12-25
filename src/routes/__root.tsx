import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
  useLocation,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { CustomerSession } from "@/components/site/customer-session";
import { CustomerAuthDialog } from "@/components/site/customer-auth-dialog";
import { SeasonOfferPoster } from "@/components/site/season-offer-poster";
import { CurrencyProvider } from "@/components/site/currency-provider";
import { displayPreferencesQuery } from "@/lib/display-preferences.functions";
import { seasonOfferQuery } from "@/lib/season-offer.functions";
import { seasonPosterPath } from "@/lib/season-offer";
import { StoreInstallProvider } from "@/components/site/store-install";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <BrandIcon size={64} alt={BRAND.name} className="mx-auto" priority />
        <p className="caption-3 mt-8 uppercase tracking-wider text-primary">Error 404</p>
        <h1 className="heading-4 mt-3 text-foreground">This page is not in the store</h1>
        <p className="body-6 mt-3 text-muted-foreground">The link may be old or the page was moved. Browse the current offers instead.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="button-sm rounded-full bg-primary px-3 py-2 text-primary-foreground transition duration-300 hover:bg-primary/90">
            Go to Home
          </Link>
          <Link to="/shop" className="button-sm rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
            Explore offers
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Both answers travel with the first page, so the page neither waits for them again in the browser nor swaps its top section later.
  loader: async ({ context, location }) => {
    const [preferences, season] = await Promise.all([
      context.queryClient.ensureQueryData(displayPreferencesQuery),
      seasonPosterPath(location.pathname)
        ? context.queryClient.ensureQueryData(seasonOfferQuery).then((offer) => ({ offer }), () => null)
        : null,
    ]);
    return { preferences, season };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Foxy AI Hub — Premium AI & Software Marketplace" },
      { name: "description", content: "Premium AI tools, software plans and licences from Foxy AI Hub." },
      { name: "author", content: "Foxy AI Hub" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Foxy AI Hub" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/foxy-bag-icon-96.png", type: "image/png", sizes: "96x96" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: location => location.pathname });
  const management = pathname.startsWith("/admin") || pathname.startsWith("/hub-admin");
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <HeadContent />
        {!management && <link rel="manifest" href="/manifest.webmanifest" />}
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      window.dispatchEvent(new Event("foxgen-session-change"));
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <StoreInstallProvider><CustomerSession><CurrencyProvider><CustomerAuthDialog><Outlet /><SeasonOfferPoster /></CustomerAuthDialog></CurrencyProvider></CustomerSession></StoreInstallProvider>
    </QueryClientProvider>
  );
}
