import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Headset, Package, ReceiptX, ShieldCheck, Timer, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { countUpValue } from "@/lib/count-up";

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * Counts from 0 to the real value once the number scrolls into view. Writes the text straight to the
 * element each frame (no React state per frame). Reduced motion shows the final value at once.
 */
function useCountUp(target: number | null, duration = 1800) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (target === null || !el) return;
    setDone(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0 || typeof IntersectionObserver === "undefined") {
      el.textContent = fmt(target);
      setDone(true);
      return;
    }
    el.textContent = "0";
    let raf = 0;
    const run = () => {
      let start = 0;
      const tick = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / duration);
        el.textContent = fmt(countUpValue(target, p));
        if (p < 1) raf = requestAnimationFrame(tick);
        else setDone(true);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          run();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [target, duration]);
  return { ref, done };
}

function CountUp({ value, error, className, suffix }: { value: number | null; error?: boolean; className: string; suffix?: string }) {
  const { ref, done } = useCountUp(value);
  if (value === null) {
    if (error) return <span className={`${className} text-muted-foreground`}>—</span>;
    return <span className="inline-block h-[0.9em] w-[3ch] animate-pulse rounded-lg bg-primary/10 align-middle" aria-label="Loading" />;
  }
  return (
    <span className={`trust-count ${done ? "trust-count-done" : ""} ${className}`}>
      {/* Screen readers get the real number straight away; the animated digits are visual only. */}
      <span className="sr-only">{fmt(value)}{suffix ? ` ${suffix}` : ""}</span>
      <span aria-hidden="true">
        <span ref={ref}>0</span>
        {suffix && <span className="ml-1 text-[0.5em]">{suffix}</span>}
      </span>
    </span>
  );
}

/** Animated clock: the minute hand sweeps, the hour hand creeps, a soft glow breathes behind it. */
function DeliveryClock() {
  return (
    <span className="relative inline-flex size-8 shrink-0 items-center justify-center" aria-hidden="true">
      <span className="trust-clock-glow absolute inset-0 rounded-full" />
      <span className="relative flex size-full items-center justify-center rounded-full border border-primary/20 bg-card shadow-soft">
        <svg viewBox="0 0 64 64" className="size-6 text-primary">
          <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle className="trust-clock-arc" cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="50 100" transform="rotate(-90 32 32)" />
          <g className="trust-clock-hour">
            <line x1="32" y1="32" x2="32" y2="21" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </g>
          <g className="trust-clock-minute">
            <line x1="32" y1="32" x2="32" y2="15" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="32" cy="32" r="3.5" fill="currentColor" />
        </svg>
      </span>
    </span>
  );
}

/** One small statistic: icon, value and a short uppercase label on a single line. */
function StatTile({ Icon, label, children }: { Icon: typeof Package; label: string; children: ReactNode }) {
  return (
    <div className="trust-card flex min-w-0 flex-col items-center gap-1 px-2 py-2.5 text-center sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-left">
      <span className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary sm:inline-flex"><Icon size={16} weight="bold" /></span>
      <p className="heading-6 tabular-nums leading-none sm:heading-5 sm:leading-none">{children}</p>
      <p className="caption-4 min-w-0 uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  );
}

const PROMISE = [
  { Icon: Timer, text: "Within 30 minutes of payment confirmation" },
  { Icon: Headset, text: "Personal follow up if late" },
  { Icon: ReceiptX, text: "Full refund if we cannot deliver" },
];

/**
 * Slim trust band under the hero: real member count (count up from 0), products in stock,
 * typical review time and the 30 minute delivery and refund promise on one line.
 * The full wording of the promise lives in the FAQ and on the Terms page.
 */
export function TrustStatsBand({
  members,
  membersError,
  inStock,
  reviewMinutes,
}: {
  members: number | null;
  membersError: boolean;
  inStock: number | null;
  reviewMinutes: number | null;
}) {
  return (
    <section aria-labelledby="delivery-title" className="trust-band relative w-full overflow-hidden border-y border-primary/15">
      <span className="trust-line top-0" aria-hidden="true"><span className="trust-line-glow" /></span>

      <div className="container-page py-4 lg:py-5">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <StatTile Icon={UsersThree} label="Members">
            <CountUp value={members} error={membersError} className="trust-number" />
          </StatTile>
          <StatTile Icon={Package} label="In stock">
            <CountUp value={inStock} className="" />
          </StatTile>
          {reviewMinutes ? (
            <StatTile Icon={ShieldCheck} label="Payment check">
              <CountUp value={reviewMinutes} suffix="min" className="" />
            </StatTile>
          ) : (
            <StatTile Icon={ShieldCheck} label="Payments">
              <span className="title-3">Owner checked</span>
            </StatTile>
          )}
        </div>

        <div className="trust-card trust-card-accent mt-2 flex flex-col gap-2 px-3 py-2.5 sm:mt-3 sm:px-4 lg:flex-row lg:items-center lg:gap-5">
          <h2 id="delivery-title" className="title-4 flex shrink-0 items-center gap-2">
            <DeliveryClock /> Guaranteed delivery within 30 minutes
          </h2>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
            {PROMISE.map(({ Icon, text }) => (
              <li key={text} className="caption-4 inline-flex items-center gap-1.5 text-muted-foreground">
                <Icon size={14} weight="bold" className="shrink-0 text-primary" /> {text}
              </li>
            ))}
          </ul>
          <Link to="/terms" hash="delivery" className="caption-4 shrink-0 text-primary underline">Delivery and refund policy</Link>
        </div>
      </div>
    </section>
  );
}
