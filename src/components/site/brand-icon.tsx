import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BRAND } from "@/lib/brand";
import { publicSeasonOffer } from "@/lib/season-offer.functions";

type IconProps = {
  /** Rendered size in pixels; the symbol is a vector so any size stays sharp. */
  size?: number;
  className?: string;
  /** Text for screen readers; leave empty when the brand name is written next to the icon. */
  alt?: string;
  /** "auto" wears the Santa hat while the seasonal offer is live; false always shows the original. */
  festive?: "auto" | boolean;
  priority?: boolean;
};

/** True while the seasonal coupon really works; shares the poster's cached answer. */
export function useSeasonLive(enabled = true): boolean {
  const load = useServerFn(publicSeasonOffer);
  const { data } = useQuery({ queryKey: ["season-offer"], queryFn: () => load(), staleTime: 5 * 60_000, enabled });
  return Boolean(data);
}

function Icon({ size = 40, className = "", alt = "", winter, priority }: Omit<IconProps, "festive"> & { winter: boolean }) {
  return (
    <img
      src={winter ? BRAND.markWinter : BRAND.mark}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      {...(priority ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      data-brand-icon={winter ? "winter" : "original"}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none object-contain ${className}`}
    />
  );
}

function SeasonalIcon(props: Omit<IconProps, "festive">) {
  return <Icon {...props} winter={useSeasonLive()} />;
}

/** The standalone fox symbol. Transparent, no frame, works on light and dark surfaces. */
export function BrandIcon({ festive = "auto", ...props }: IconProps) {
  return festive === "auto" ? <SeasonalIcon {...props} /> : <Icon {...props} winter={festive} />;
}

/** Calm loading screen with the brand symbol. */
export function BrandLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 bg-background text-muted-foreground">
      <BrandIcon size={56} festive={false} className="brand-loader-icon" priority />
      <span className="caption-3">{label}…</span>
    </div>
  );
}

/** Swaps the browser-tab icon to the winter edition while the seasonal offer is live. */
export function SeasonalFavicon({ live }: { live: boolean }) {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
    if (!link) return;
    link.href = live ? BRAND.markWinter : "/favicon.svg";
    return () => { link.href = "/favicon.svg"; };
  }, [live]);
  return null;
}
