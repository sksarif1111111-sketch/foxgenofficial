import { useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CustomerAuthForm } from "@/components/site/customer-auth-form";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import { safeCustomerRedirect } from "@/lib/customer-auth.policy";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: safeCustomerRedirect(s["redirect"]) }),
  head: () => ({ meta: [
    { title: "Sign in & create account — Foxgen AI Store" },
    { name: "description", content: "Sign in to Foxgen AI Store with your email and password to place and track your website orders." },
    { property: "og:title", content: "Your account — Foxgen AI Store" },
    { property: "og:description", content: "Secure shopping with email verification and your preferred sign-in method." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }), component: LoginPage,
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const complete = useCallback(async () => { await navigate({ to: redirect, replace: true }); }, [redirect, navigate]);
  return <div className="min-h-dvh bg-background text-foreground">
    <SiteNav/>
    <main id="main" className="container-page flex min-h-[60dvh] items-center justify-center py-16"><div className="text-center"><img src={BRAND.mark} alt="" width={64} height={64} className="brand-logo mx-auto mb-6 size-16 rounded-lg"/><h1 className="heading-4">{BRAND.name}</h1></div></main>
    <SiteFooter/>
    <Dialog open onOpenChange={open => { if (!open) void navigate({ to: "/", replace: true }); }}>
      <DialogContent className="customer-auth-modal max-w-[384px] gap-0 p-5 sm:p-6" overlayClassName="customer-auth-overlay"><CustomerAuthForm redirect={redirect} onComplete={complete}/></DialogContent>
    </Dialog>
  </div>;
}
