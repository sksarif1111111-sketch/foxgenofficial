import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** The browser offers its install prompt once, often before this card mounts, so it is kept here. */
let offer: InstallEvent | null = null;
const watchers = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    watchers.forEach((notify) => notify());
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    watchers.forEach((notify) => notify());
  });
}

type View = "hidden" | "prompt" | "iphone" | "manual";

function currentView(): View {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "hidden";
  if (offer) return "prompt";
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ? "iphone" : "manual";
}

/** Dashboard card that puts the Control dashboard on the phone's home screen as an app. */
export function InstallApp() {
  const [view, setView] = useState<View>("hidden");
  useEffect(() => {
    const update = () => setView(currentView());
    update();
    watchers.add(update);
    return () => { watchers.delete(update); };
  }, []);
  if (view === "hidden") return null;

  const install = async () => {
    const event = offer;
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "accepted") offer = null;
    setView(currentView());
  };

  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-5 shadow-soft" aria-labelledby="install-title" data-testid="install-app">
      <div className="flex items-center gap-3">
        <Smartphone className="size-5 text-primary" />
        <h3 id="install-title" className="font-semibold">Install the dashboard app</h3>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Adds a Foxy Control icon to your phone. It opens this dashboard directly, full screen, without the browser bar.</p>
      {view === "prompt" && (
        <Button onClick={() => void install()} className="mt-4 min-h-11 gap-2"><Smartphone className="size-4" /> Install app</Button>
      )}
      {view === "iphone" && (
        <p className="mt-3 text-sm">In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</p>
      )}
      {view === "manual" && (
        <p className="mt-3 text-sm">Open the browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
      )}
    </section>
  );
}
