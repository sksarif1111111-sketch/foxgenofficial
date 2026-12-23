import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard, FacebookLogo, Headset, Package, TelegramLogo, WhatsappLogo, YoutubeLogo } from "@phosphor-icons/react/dist/ssr";
import { BrandMark } from "@/components/site/site-nav";
import { AdminAccessDialog } from "@/components/admin/admin-access-form";
import { publicSiteInfo } from "@/lib/site.functions";
import { BRAND } from "@/lib/brand";
import { Snowflake } from "@phosphor-icons/react/dist/ssr";
import { SEASON_OFFER } from "@/config/season-offer";
import { useSeasonOffer } from "@/components/site/season";
import { StoreInstallCard } from "@/components/site/store-install";

const COLUMNS = [
  {
    title: "Store",
    links: [
      { to: "/shop", label: "All products" },
      { to: "/offers", label: "Latest offers" },
      { to: "/extension", label: "FoxGEN Pro extension" },
    ],
  },
  {
    title: "Members",
    links: [
      { to: "/hub", label: "Free rewards" },
      { to: "/account", label: "My account" },
      { to: "/shop", label: "My orders", search: { view: "orders" } },
      { to: "/chat", label: "Ask Foxy AI" },
    ],
  },
  {
    title: "Shopping help",
    links: [
      { to: "/", hash: "faq", label: "FAQs" },
      { to: "/tutorials", label: "Buying guide" },
      { to: "/support", label: "Customer support" },
    ],
  },
  {
    title: "Policies",
    links: [
      { to: "/terms", hash: "payments", label: "Payments" },
      { to: "/terms", hash: "delivery", label: "Delivery" },
      { to: "/terms", hash: "refunds", label: "Refunds" },
      { to: "/privacy", label: "Privacy policy" },
      { to: "/terms", label: "Terms and conditions" },
    ],
  },
] as const;

const SERVICE_LINKS = [
  { Icon: CreditCard, title: "Payment methods", text: "See how payments are checked", to: "/terms", hash: "payments" },
  { Icon: Package, title: "Digital delivery", text: "What happens after confirmation", to: "/terms", hash: "delivery" },
  { Icon: Headset, title: "Order support", text: "Get help with a purchase", to: "/support", hash: undefined },
] as const;

export function SiteFooter({ paymentMethods = [] }: { paymentMethods?: string[] }) {
  const load = useServerFn(publicSiteInfo);
  const { data } = useQuery({ queryKey: ["site-info"], queryFn: () => load() });
  const l = data?.links ?? {};
  const season = useSeasonOffer();
  const methods = [...new Set(paymentMethods.map(name => name.trim()).filter(Boolean))];
  // Only the owner's saved links are shown; each one is named for what it opens.
  const bot = l.bot_username?.replace(/^@/, "");
  const social = [
    { href: bot && /^[A-Za-z0-9_]{5,32}$/.test(bot) ? `https://t.me/${bot}` : undefined, label: "Order bot on Telegram", Icon: TelegramLogo },
    { href: l.telegram_channel_1, label: l.telegram_channel_1_name || "Telegram channel", Icon: TelegramLogo },
    { href: l.telegram_channel_2, label: l.telegram_channel_2_name || "Telegram group", Icon: TelegramLogo },
    { href: l.whatsapp_url || l.whatsapp_official_url, label: "WhatsApp channel", Icon: WhatsappLogo },
    { href: l.community_url, label: "WhatsApp community", Icon: WhatsappLogo },
    { href: l.facebook_url, label: "Facebook", Icon: FacebookLogo },
    { href: l.youtube_url, label: "YouTube", Icon: YoutubeLogo },
  ].filter((item, i, list): item is { href: string; label: string; Icon: typeof TelegramLogo } => !!item.href && /^https:\/\//i.test(item.href) && list.findIndex(other => other.href === item.href) === i);

  return (
    <footer className="site-footer surface-ink relative mt-6 sm:mt-16">
      <div className="border-y border-border bg-navy text-navy-foreground">
        <div className="container-page grid divide-y divide-current/15 py-2 md:grid-cols-3 md:divide-x md:divide-y-0 md:py-5">
          {SERVICE_LINKS.map(({ Icon, title, text, to, hash }) => (
            <Link key={title} to={to} hash={hash} className="group flex items-center gap-3 py-3 md:px-4 lg:gap-4 lg:px-6">
              <Icon size={28} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span><strong className="title-3 block group-hover:underline">{title}</strong>
                <span className="body-6 opacity-85">{text}</span></span>
            </Link>
          ))}
        </div>
      </div>
      <div className="container-page grid grid-cols-2 gap-3 py-6 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-8 sm:py-10 lg:grid-cols-[1.7fr_1fr_1fr_1fr_1fr] lg:gap-8 lg:py-12">
        <div className="col-span-full max-w-sm space-y-3 pb-2 sm:space-y-4 sm:pb-0 lg:col-span-1">
          <BrandMark tone="inverse" />
          <img src={BRAND.footerArt} alt={`${BRAND.name} premium digital store`} width={112} height={112} loading="lazy" decoding="async" className="size-28 object-contain" />
          <StoreInstallCard />
          <p className="body-6 text-muted-foreground">
            AI tools, streaming subscriptions, creative software and developer tools in one digital store.
          </p>
          {season && <p className="title-4 flex items-center gap-2 text-primary"><Snowflake size={16} weight="bold" aria-hidden="true" /> {SEASON_OFFER.footerGreeting}</p>}
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title} className="footer-link-group min-w-0 self-start space-y-2 rounded-xl border border-border bg-card/60 p-3 sm:space-y-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
            <p className="caption-3 uppercase tracking-wider text-primary sm:text-muted-foreground">{c.title}</p>
            <ul className="space-y-0 sm:space-y-2">
              {c.links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} hash={"hash" in link ? link.hash : undefined} search={"search" in link ? link.search : undefined}
                    className="body-6 flex min-h-8 items-center py-1 leading-4 text-foreground/90 transition-colors hover:text-primary hover:underline sm:inline-flex sm:py-0">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container-page flex flex-wrap justify-between gap-4 border-t border-border py-4 sm:gap-6 sm:py-6" data-robot-avoid="">
        {methods.length > 0 && (
          <section className="w-full sm:w-auto">
            <h2 className="title-4">Payment methods</h2>
            <ul className="mt-2 flex flex-wrap gap-2 sm:mt-3">
              {methods.map(name => <li key={name} className="caption-3 rounded-md border border-border bg-card px-3 py-2 [overflow-wrap:anywhere]">{name}</li>)}
            </ul>
          </section>
        )}
        {social.length > 0 && (
          <section className="w-full min-w-0 sm:w-auto">
            <h2 className="title-4">Community</h2>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:mt-2 sm:flex sm:flex-wrap sm:gap-x-5 sm:gap-y-1" aria-label="Social links">
              {social.map(({ href, label, Icon }) => (
                <li key={href} className="min-w-0">
                  <a href={href} target="_blank" rel="noopener noreferrer" className="footer-social-link body-6 flex h-full min-h-11 items-center gap-2 rounded-xl border border-border bg-card/60 px-3 py-2 leading-4 [overflow-wrap:anywhere] hover:border-primary/40 hover:text-primary sm:inline-flex sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:hover:underline">
                    <Icon size={20} aria-hidden="true" className="size-4 shrink-0 text-primary sm:size-5 sm:text-current" /><span className="min-w-0">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:py-6">
          <span className="caption-5 text-muted-foreground">© {new Date().getFullYear()} {BRAND.name}</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="caption-5 text-muted-foreground">A typed payment reference never marks an order as paid.</span>
            <Link to="/support" className="caption-4 hover:underline">Contact support</Link>
            <AdminAccessDialog trigger={<button type="button" className="caption-5 text-muted-foreground hover:text-foreground">Admin</button>} />
          </div>
        </div>
      </div>
    </footer>
  );
}
