import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChatCircleDots, Clock, CreditCard, Lock, MagnifyingGlass, Question, ShieldCheck, TelegramLogo, Ticket, UploadSimple, UserCircle, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { publicSiteInfo } from "@/lib/site.functions";
import { BRAND } from "@/lib/brand";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";

export const Route = createFileRoute("/tutorials")({
  head: () => ({
    meta: [
      { title: "How to buy — Foxy AI Hub" },
      { name: "description", content: "Step-by-step guide to buying digital products on Foxy AI Hub, including choosing a product, paying, delivery and keeping your account safe." },
      { property: "og:title", content: "How to buy — Foxy AI Hub" },
      { property: "og:description", content: `How to order digital products from ${BRAND.name}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${BRAND.site}/tutorials` }],
  }),
  component: TutorialsPage,
});

const STEPS = [
  { icon: UserCircle, title: "Create an account and log in", text: "Open the account menu, choose Sign up and enter your name, country, email and a password. Confirm the email we send you, then log in with the same email and password." },
  { icon: MagnifyingGlass, title: "Choose a product and quantity", text: "Check the plan, price and availability. Buy now takes you to the quantity selector. Add to cart saves products in this tab so you can check out each one separately." },
  { icon: CreditCard, title: "Pay", text: "Choose a payment method available for your product. Check the final amount and currency, then follow the instructions shown at checkout." },
  { icon: UploadSimple, title: "Upload the screenshot and UTR number / Order ID", text: "After paying, upload a clear screenshot and paste the UTR / reference number (UPI) or the Order ID (Binance Pay and USDT) exactly as your payment app shows it. Both are needed." },
  { icon: Clock, title: "What happens next", text: "A real person checks that your payment arrived. Uploading proof is not confirmation yet. Once the payment is confirmed, delivery is guaranteed within 30 minutes, by email and on My orders. Contact support with your order number if you need help." },
  { icon: Ticket, title: "Use a coupon", text: "At checkout, type your code in “Apply coupon” and tap Apply. The discount and new total appear before you pay." },
];

const SAFETY = [
  "Never share your password or OTP codes with anyone — our team will never ask for them.",
  "Change the password of a delivered account the first time you sign in, when the product allows it.",
  "We never ask for payment by direct message. Pay only to the details shown at checkout; USDT must be sent on BNB Smart Chain (BEP-20).",
  "Keep your order number (FG-…). If something is wrong, message support with it and we will fix it or refund an undeliverable order.",
];

const FAQ = [
  { q: "How long does delivery take?", a: "Delivery is guaranteed within 30 minutes after your payment is confirmed, subject to product availability and order verification. The time does not start when you upload proof." },
  { q: "Where do I find my product?", a: "In the email we send, on the My Orders page of your account and in Telegram if your account is linked." },
  { q: "I paid but forgot to upload the screenshot.", a: "Open My Orders, select the order and upload the screenshot and your UTR number or Order ID there." },
  { q: "Can I get a refund?", a: "If we cannot deliver your order, you get a refund. Contact support with your order number." },
  { q: "My coupon does not work.", a: "Check the spelling, the expiry date and whether it applies to that product. The message under the coupon box tells you why." },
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
        <div className="container-page secondary-art-header py-10 sm:py-14">
          <img src="/images/foxy/support-guide.webp" alt="" width={600} height={400} className="support-guide-art" />
          <p className="eyebrow text-primary">Buying guide</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-5xl">How to buy on {BRAND.name}</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">From choosing an AI product to receiving it safely — everything step by step.</p>
        </div>
      </header>
      <main id="main" className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_320px] sm:py-14">
        <div className="space-y-12">
          <section aria-labelledby="steps-title">
            <h2 id="steps-title" className="text-2xl font-bold">Buy step by step</h2>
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
          <section aria-labelledby="faq-title">
            <h2 id="faq-title" className="flex items-center gap-2 text-2xl font-bold"><Question size={22} className="text-primary" /> FAQ</h2>
            <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card shadow-soft">
              {FAQ.map((f) => (
                <details key={f.q} className="group p-5">
                  <summary className="cursor-pointer list-none font-semibold">{f.q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <Link to="/shop" className="block rounded-2xl bg-primary p-5 text-primary-foreground">
            <span className="block font-semibold">Start shopping</span>
            <span className="mt-1 block text-sm opacity-90">Browse AI products →</span>
          </Link>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-3 rounded-2xl bg-success p-5 text-lg font-semibold text-success-foreground shadow-soft hover:opacity-90">
              <WhatsappLogo size={28} weight="fill" /> 💬 Chat on WhatsApp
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
