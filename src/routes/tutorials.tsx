import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChatCircleDots, CreditCard, Lock, MagnifyingGlass, Package, ShieldCheck, TelegramLogo, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { publicSiteInfo } from "@/lib/site.functions";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";

export const Route = createFileRoute("/tutorials")({
  head: () => ({
    meta: [
      { title: "How to buy — Foxgen AI Store" },
      { name: "description", content: "Step-by-step guide to buying AI products on Foxgen AI Store: choosing a product, paying, delivery and keeping your account safe." },
      { property: "og:title", content: "How to buy — Foxgen AI Store" },
      { property: "og:description", content: "Choose, pay, receive and stay secure — the Foxgen buying guide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TutorialsPage,
});

const STEPS = [
  { icon: MagnifyingGlass, title: "Choose your AI product", text: "Open Shop, pick a product and check the price, stock and what is included. Green “In stock” means it can be delivered now." },
  { icon: Package, title: "Pick a quantity and checkout", text: "Tap Buy, choose how many you need and sign in with your email. Your order number (FG-…) appears straight away." },
  { icon: CreditCard, title: "Pay with your preferred method", text: "UPI for India, or Binance Pay / USDT on BNB Smart Chain (BEP-20). Send the exact amount, then upload your payment screenshot and transaction ID." },
  { icon: ShieldCheck, title: "We check and deliver", text: "A real person checks every payment. Most orders are delivered within 30 minutes to your email and My Orders page." },
];

const SAFETY = [
  "Change the password of any delivered account the first time you sign in, when the product allows it.",
  "Never share your login details, OTP codes or screenshots of them with anyone — our team never asks for your password.",
  "Pay only to the addresses shown at checkout. USDT must be sent on BNB Smart Chain (BEP-20); other networks cannot be recovered.",
  "Keep your order number. If something is wrong, message support with it and we will fix it or refund an undeliverable order.",
];

function TutorialsPage() {
  const load = useServerFn(publicSiteInfo);
  const { data } = useQuery({ queryKey: ["site-info"], queryFn: () => load() });
  const links = data?.links ?? {};
  const whatsapp = links.whatsapp_support_url;
  const telegram = links.support_url;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <header className="border-b border-border bg-card">
        <div className="container-page py-10 sm:py-14">
          <p className="eyebrow text-primary">Buying guide</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-5xl">How to buy on Foxgen</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">From choosing an AI product to receiving it safely — everything in four steps.</p>
        </div>
      </header>
      <main id="main" className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_320px] sm:py-14">
        <div className="space-y-12">
          <section aria-labelledby="steps-title">
            <h2 id="steps-title" className="text-2xl font-bold">Buy in four steps</h2>
            <ol className="mt-5 grid gap-4 sm:grid-cols-2">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground"><s.icon size={20} /></span>
                    <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  </div>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="safety-title" className="rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 id="safety-title" className="flex items-center gap-2 text-2xl font-bold"><Lock size={22} className="text-primary" /> Stay secure</h2>
            <ul className="mt-4 space-y-3">
              {SAFETY.map((t) => <li key={t} className="flex gap-3 text-sm leading-relaxed text-muted-foreground"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-success" />{t}</li>)}
            </ul>
          </section>
        </div>
        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <Link to="/shop" className="block rounded-2xl bg-primary p-5 text-primary-foreground">
            <span className="block font-semibold">Start shopping</span>
            <span className="mt-1 block text-sm opacity-90">Browse AI products →</span>
          </Link>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft hover:border-primary/40">
              <WhatsappLogo size={26} className="text-success" />
              <span className="flex-1"><span className="block font-semibold">Message us on WhatsApp</span><span className="text-xs text-muted-foreground">Direct help with orders</span></span>
            </a>
          )}
          {telegram && (
            <a href={telegram} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft hover:border-primary/40">
              <TelegramLogo size={26} className="text-primary" />
              <span className="flex-1"><span className="block font-semibold">Telegram support</span><span className="text-xs text-muted-foreground">Chat with our team</span></span>
            </a>
          )}
          <Link to="/support" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft hover:border-primary/40">
            <ChatCircleDots size={26} className="text-primary" />
            <span className="flex-1"><span className="block font-semibold">Help centre</span><span className="text-xs text-muted-foreground">All support options</span></span>
          </Link>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
