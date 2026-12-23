import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DownloadSimple, DotsThreeVertical, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { BrandIcon } from "@/components/site/brand-icon";
import { BRAND } from "@/lib/brand";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallContext = { installed: boolean; open: () => void };
const Context = createContext<InstallContext>({ installed: false, open: () => {} });

/** One request-owned browser prompt for every public install entry point. No offline cache. */
export function StoreInstallProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(mode.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    update();
    setPlatform(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios" : /android/i.test(navigator.userAgent) ? "android" : "desktop");
    setPreview(window.location.hostname === "localhost" || window.location.hostname.includes("preview") || window.self !== window.top);
    const capture = (event: Event) => { event.preventDefault(); setOffer(event as InstallEvent); };
    const complete = () => { setInstalled(true); setOffer(null); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    mode.addEventListener("change", update);
    return () => { window.removeEventListener("beforeinstallprompt", capture); window.removeEventListener("appinstalled", complete); mode.removeEventListener("change", update); };
  }, []);
  const install = async () => {
    if (!offer || busy) return;
    setBusy(true); setError("");
    try {
      await offer.prompt();
      const choice = await offer.userChoice;
      setOffer(null);
      if (choice.outcome === "accepted") { setInstalled(true); }
    } catch { setOffer(null); setError("The browser could not open installation. Use the browser menu instructions below."); }
    finally { setBusy(false); }
  };
  return <Context.Provider value={{ installed, open: () => { setError(""); setVisible(true); } }}>
    {children}
    <Dialog open={visible} onOpenChange={setVisible}>
      <DialogContent className="max-w-md rounded-2xl">
        <BrandIcon size={72} priority />
        <DialogTitle>Install Foxy AI Hub</DialogTitle>
        <DialogDescription>Keep the full store on your phone or computer with our official app icon. Shop, sign in and track orders in an app-style window.</DialogDescription>
        {installed ? <p role="status" className="title-3 flex items-center gap-2 text-success"><CheckCircle size={22} /> App installed</p> : <>
          {offer && <Button disabled={busy} onClick={() => void install()}><DownloadSimple size={20} />{busy ? "Opening installation…" : "Install now"}</Button>}
          {error && <p role="alert" className="body-6 text-destructive">{error}</p>}
          <section className="space-y-3 rounded-xl border border-border bg-muted/50 p-4" aria-label="Installation instructions">
            <p className="title-3">{platform === "ios" ? "On iPhone or iPad" : platform === "android" ? "On Android" : "On your computer"}</p>
            <p className="body-6">{platform === "ios" ? "Open this website in Safari. Tap Share, then Add to Home Screen. Keep Open as Web App enabled if shown, then tap Add." : platform === "android" ? "Open this website in Chrome. Tap the browser’s three-dot menu, then Install app or Add to Home screen, and confirm." : "Open this website in Chrome or Edge. Use the install icon in the address bar, or the browser menu → Install Foxy AI Hub / Apps → Install this site as an app. The desktop layout stays the same."}</p>
          </section>
        </>}
        <p className="body-6 text-muted-foreground">Internet is required. Published website changes appear when you open or reload the app. No APK downloads or separate app updates are needed.</p>
        {preview && <p className="caption-3 text-muted-foreground">Installation may not be available in this preview. Open the published website directly in your browser.</p>}
        <a href={BRAND.site} target="_blank" rel="noopener noreferrer" className="button-sm text-primary underline underline-offset-4">Open foxyaihub.com</a>
      </DialogContent>
    </Dialog>
  </Context.Provider>;
}

export function StoreInstallButton({ className = "" }: { className?: string }) {
  const { installed, open } = useContext(Context);
  return <Button variant="outline" className={className} onClick={open}><DownloadSimple size={18} aria-hidden="true" />{installed ? "App installed" : "Install app"}</Button>;
}

export function StoreInstallCard({ className = "" }: { className?: string }) {
  return <section aria-label="Foxy AI Hub app" className={`rounded-xl border border-border bg-card p-4 ${className}`}>
    <div className="flex items-center gap-3"><BrandIcon size={40} /><h2 className="title-3">Foxy AI Hub on your device</h2></div>
    <p className="body-6 mt-2 text-muted-foreground">Your store, account and orders. Our logo on your home screen. Always connected to the live website.</p>
    <StoreInstallButton className="mt-4" />
  </section>;
}

export function StoreAppMenu() {
  const { installed, open } = useContext(Context);
  return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="More options" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><DotsThreeVertical size={22} weight="bold" /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="end"><DropdownMenuItem onSelect={open}><DownloadSimple />{installed ? "App installed" : "Install app"}</DropdownMenuItem></DropdownMenuContent>
  </DropdownMenu>;
}