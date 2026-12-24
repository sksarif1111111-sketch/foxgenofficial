import { useRef, useState } from "react";
import { Copy, CornersOut, MagnifyingGlassMinus, MagnifyingGlassPlus, ShareNetwork, TelegramLogo, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { ProductStage } from "./product-stage";

export function ProductImage({ name, image, logo }: { name: string; image: string | null; logo: string | null }) {
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  if (!image || failed) {
    return <div className="product-detail-image product-detail-fallback"><ProductStage name={name} logo={logo} detail eager /></div>;
  }
  const toggleZoom = () => {
    setZoom(!zoom);
    requestAnimationFrame(() => {
      const el = canvas.current;
      if (el) el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2);
    });
  };
  return (
    <Dialog onOpenChange={() => setZoom(false)}>
      <DialogTrigger asChild>
        <button type="button" aria-label={"View full image of " + name}
          className="product-detail-image product-detail-fallback group relative cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring">
          <ProductStage key={image} name={name} logo={logo} image={image} detail eager onImageError={() => setFailed(true)} />
          <div className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full border border-border bg-background/95 shadow-soft group-hover:text-primary"><CornersOut size={21} /></div>
        </button>
      </DialogTrigger>
      <DialogContent overlayClassName="store-dialog-overlay z-[150]" className="store-dialog z-[151] h-dvh max-h-none w-full max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-none border-0 p-0 sm:p-0">
        <div className="flex min-w-0 items-center gap-2 border-b border-border py-2 pl-4 pr-16">
          <DialogTitle className="title-3 min-w-0 flex-1 truncate">{name}</DialogTitle>
          <DialogDescription className="sr-only">Zoom in and scroll to inspect the full image. Press Escape to close.</DialogDescription>
          <Button variant="outline" className="size-11 p-0" aria-label={zoom ? "Zoom out" : "Zoom in"} onClick={toggleZoom}>
            {zoom ? <MagnifyingGlassMinus size={20} /> : <MagnifyingGlassPlus size={20} />}
          </Button>
        </div>
        <div ref={canvas} className="min-h-0 min-w-0 overflow-auto overscroll-contain" tabIndex={0}>
          <img src={image} alt={name} onDoubleClick={toggleZoom}
            className={"max-w-none object-contain " + (zoom ? "h-[200%] w-[200%] cursor-zoom-out" : "size-full cursor-zoom-in")} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ProductShare({ id, name }: { id: string; name: string }) {
  const url = BRAND.site + "/product/" + encodeURIComponent(id);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setMessage("Select and copy the link above.");
    }
  };
  const share = async () => {
    if (typeof navigator.share !== "function") { setOpen(true); return; }
    try { await navigator.share({ title: name, url }); }
    catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setOpen(true);
    }
  };
  return (
    <Dialog open={open} onOpenChange={next => { if (next) void share(); else { setOpen(false); setMessage(""); } }}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="ml-auto h-11 gap-1.5 px-2"><ShareNetwork size={18} /> Share</Button>
      </DialogTrigger>
      <DialogContent overlayClassName="store-dialog-overlay z-[150]" className="store-dialog z-[151]">
        <DialogTitle className="pr-10">Share product</DialogTitle>
        <DialogDescription className="break-words">{name}</DialogDescription>
        <input aria-label="Product link" ref={input} value={url} readOnly onFocus={e => e.currentTarget.select()}
          className="h-11 w-full min-w-0 rounded-lg border border-border bg-muted px-3 text-base" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Button className="h-11" onClick={copy}><Copy /> Copy link</Button>
          <Button asChild variant="outline" className="h-11"><a target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text=" + encodeURIComponent(name + " " + url)}><WhatsappLogo /> WhatsApp</a></Button>
          <Button asChild variant="outline" className="h-11"><a target="_blank" rel="noopener noreferrer" href={"https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodeURIComponent(name)}><TelegramLogo /> Telegram</a></Button>
        </div>
        <p className="body-6 text-muted-foreground" role="status">{message}</p>
      </DialogContent>
    </Dialog>
  );
}
