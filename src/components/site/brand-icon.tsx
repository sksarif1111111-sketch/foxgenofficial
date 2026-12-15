import { BRAND } from "@/lib/brand";

type IconProps = {
  /** Rendered size in pixels. */
  size?: number;
  className?: string;
  /** Text for screen readers; leave empty when the brand name is written next to the icon. */
  alt?: string;
  priority?: boolean;
};

/** The owner's logo, shown exactly as supplied. Round with transparent corners, so it sits on light and dark surfaces. */
export function BrandIcon({ size = 40, className = "", alt = "", priority }: IconProps) {
  return (
    <img
      src={size > 120 ? BRAND.logo : BRAND.mark}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      {...(priority ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none object-contain ${className}`}
    />
  );
}

/** Calm loading screen with the brand logo. */
export function BrandLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 bg-background text-muted-foreground">
      <BrandIcon size={56} className="brand-loader-icon" priority />
      <span className="caption-3">{label}…</span>
    </div>
  );
}
