import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Download, FolderOpen, KeyRound, MonitorCog, ToggleRight } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { FOXGEN_540, FOXGEN_550, FOXGEN_570, FOXGEN_620 } from "@/lib/extension-releases";
import { ExtensionDownloadButton } from "@/components/site/extension-download-button";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";

export const Route = createFileRoute("/extension")({
  head: () => ({
    meta: [
      { title: "FoxGEN Pro Extension — Download | Foxy AI Hub" },
      {
        name: "description",
        content: "Download the FoxGEN Pro browser extension for lovable.dev. Activate it with a FoxGEN licence key on any number of devices.",
      },
      { property: "og:title", content: "FoxGEN Pro Extension — Download" },
      { property: "og:description", content: "Download FoxGEN Pro and activate it with your licence key." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${BRAND.site}/extension` }],
  }),
  component: DownloadPage,
});

type Release = {
  name: string;
  version: string;
  tag: string;
  notes: string;
  href: string;
  file: string;
  logo?: string;
  recommended?: boolean;
  comingSoon?: boolean;
};

const RELEASES: Release[] = [
  {
    ...FOXGEN_540,
    tag: "Recommended",
    logo: BRAND.mark,
    recommended: true,
  },
  {
    ...FOXGEN_550,
    tag: "Coming soon",
    notes: "Full FoxGEN branding and English interface. Available soon.",
    logo: BRAND.mark,
    comingSoon: true,
  },
  {
    ...FOXGEN_620,
    tag: "Premium edition",
    logo: BRAND.mark,
  },
  {
    ...FOXGEN_570,
    tag: "PC edition",
    logo: BRAND.mark,
  },
];

const STEPS = [
  { icon: Download, title: "Download & unzip", text: "Save the ZIP and extract it to a folder on your computer." },
  { icon: ToggleRight, title: "Developer mode", text: "Open your browser’s Extensions page and switch on Developer mode." },
  { icon: FolderOpen, title: "Load unpacked", text: "Click “Load unpacked” and choose the extracted folder." },
  { icon: KeyRound, title: "Activate", text: "Open lovable.dev and paste your FoxGEN licence key." },
];

const ACTIVATE = [
  "Buy a FoxGEN Pro licence key in the Shop — it arrives by email and in My Orders.",
  "Open lovable.dev and sign in to your Lovable account.",
  "Click the FoxGEN Pro icon or panel that appears on the page.",
  "Paste your licence key exactly as delivered and press Activate.",
  "When it shows active, reload the Lovable tab once and start building.",
];
const TROUBLE = [
  "Open your browser’s Extensions page, press Reload on FoxGEN Pro, then refresh the Lovable tab.",
  "Make sure you installed V5.40 from this page and removed older builds.",
  "Copy the key again without extra spaces.",
  "Still stuck? Message support with your order number.",
];

export default function DownloadPage() {
  const [latest, ...others] = RELEASES;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />

      <section className="container-page pt-4 sm:pt-6">
        <div className="surface-ink relative overflow-hidden rounded-3xl">
          <div className="bg-grid-ink pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative grid gap-10 px-6 py-12 sm:px-10 sm:py-16 lg:grid-cols-[1fr_auto] lg:items-center lg:px-14">
            <div className="max-w-xl">
              <p className="eyebrow text-primary">FoxGEN Pro · Browser extension</p>
              <h1 className="mt-4 text-4xl font-bold leading-[1.05] sm:text-6xl">Build faster on lovable.dev.</h1>
              <p className="mt-4 text-muted-foreground sm:text-lg">
                Free to download. The extension unlocks with a valid FoxGEN licence key and works on multiple devices.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ExtensionDownloadButton
                  href={latest.href}
                  file={latest.file}
                  className="h-12 px-6 shadow-ember"
                >
                  Download {latest.version}
                </ExtensionDownloadButton>
                <Link to="/shop" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border px-6 text-sm font-semibold hover:bg-card">
                  Get a licence key <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
            <div className="relative mx-auto">
              <div className="absolute inset-0 rounded-full bg-primary/30 blur-3xl" />
              <img src={BRAND.logo} alt="FoxGEN Pro logo" width={200} height={200} className="relative size-40 object-contain sm:size-48" />
            </div>
          </div>
        </div>
      </section>

      <main id="main" className="container-page mt-16 space-y-20">
        <section>
          <div className="mb-6">
            <p className="eyebrow text-primary">Releases</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Choose your build</h2>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            {[latest, ...others].map((r) => (
              <div key={r.file} className="flex flex-col gap-4 border-b border-border p-5 last:border-0 sm:flex-row sm:items-center sm:p-6">
                <img src={r.logo ?? BRAND.mark} alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl object-cover ring-1 ring-border" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{r.name}</p>
                    <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">v{r.version}</span>
                    {r.comingSoon ? (
                      <span className="rounded-md bg-warning/20 px-1.5 py-0.5 text-[11px] font-medium text-warning-foreground">Coming soon</span>
                    ) : r.recommended ? (
                      <span className="rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">Recommended</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">{r.tag}</span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{r.notes}</p>
                </div>
                {r.comingSoon ? <span className="inline-flex h-10 shrink-0 items-center rounded-md border border-dashed border-border px-4 text-sm text-muted-foreground">Coming soon</span> : <ExtensionDownloadButton
                  href={r.href}
                  file={r.file}
                  variant={r.recommended ? "default" : "outline"}
                  className="h-10 shrink-0 px-4"
                >
                  {`Download ${r.version}`}
                </ExtensionDownloadButton>}
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-6 flex items-center gap-3">
            <MonitorCog className="size-5 text-primary" />
            <h2 className="text-2xl font-bold sm:text-3xl">Install in four steps</h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                    <s.icon className="size-5" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                </div>
                <p className="mt-5 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-muted-foreground">Replacing an older version? Remove it from the Extensions page first, then load the new folder.</p>
        </section>

        <section aria-labelledby="activate-title">
          <div className="mb-6 flex items-center gap-3">
            <KeyRound className="size-5 text-primary" />
            <h2 id="activate-title" className="text-2xl font-bold sm:text-3xl">Activate your licence</h2>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <ol className="space-y-3 rounded-2xl border border-border bg-card p-5 text-sm shadow-soft">
              {ACTIVATE.map((t, i) => <li key={t} className="flex gap-3"><span className="font-mono text-xs text-primary">0{i + 1}</span><span className="text-muted-foreground">{t}</span></li>)}
            </ol>
            <div className="rounded-2xl border border-border bg-card p-5 text-sm shadow-soft">
              <p className="font-semibold">Activation not working?</p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
                {TROUBLE.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
