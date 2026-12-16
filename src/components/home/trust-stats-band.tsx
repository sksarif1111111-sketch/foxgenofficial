import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CaretDown, Headset, Package, ReceiptX, ShieldCheck, Timer, UsersThree } from "@phosphor-icons/react/dist/ssr";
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
    <span className="relative inline-flex size-9 shrink-0 items-center justify-center" aria-hidden="true">
      <span className="trust-clock-glow absolute inset-0 rounded-full" />
      <span className="relative flex size-full items-center justify-center rounded-full border border-primary/20 bg-card shadow-soft">
        <svg viewBox="0 0 64 64" className="size-7 text-primary">
          <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle className="trust-clock-arc" cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="50 100" transform="rotate(-90 32 32)" />
          {[0, 90, 180, 270].map((a) => (
            <line key={a} x1="32" y1="9" x2="32" y2="13" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${a} 32 32)`} />
          ))}
          <g className="trust-clock-hour">
            <line x1="32" y1="32" x2="32" y2="21" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
          </g>
          <g className="trust-clock-minute">
            <line x1="32" y1="32" x2="32" y2="15" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <circle cx="32" cy="32" r="3" fill="currentColor" />
        </svg>
      </span>
    </span>
  );
}

/** One compact statistic: icon, uppercase label, value, one line of context. */
function StatTile({ Icon, label, note, children }: { Icon: typeof Package; label: string; note: string; children: ReactNode }) {
  return (
    <div className="trust-card flex min-w-0 flex-col gap-1 p-3">
      <p className="caption-4 flex items-center gap-1.5 uppercase tracking-wider text-primary">
        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-accent"><Icon size={12} weight="bold" /></span>
        <span className="truncate">{label}</span>
      </p>
      <p className="title-1 tabular-nums leading-tight">{children}</p>
      <p className="caption-5 hidden text-muted-foreground sm:block">{note}</p>
    </div>
  );
}

const PROMISE = [
  { Icon: Timer, title: "Delivered within 30 minutes", body: "We guarantee delivery within 30 minutes after successful payment confirmation, subject to product availability and order verification." },
  { Icon: Headset, title: "Personal follow up if late", body: "If your order is not delivered within 30 minutes, our team will personally contact you and work to complete your delivery as soon as possible." },
  { Icon: ReceiptX, title: "Full refund if we cannot deliver", body: "If we are unable to provide the purchased product, you will receive a full refund. An order that arrives late but is delivered and accepted is not refunded." },
];

/**
 * Full width trust band under the hero, kept compact: real member count (count up from 0),
 * products in stock, typical review time, the 30 minute delivery guarantee and the refund promise.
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
      <span className="trust-line bottom-0" aria-hidden="true"><span className="trust-line-glow [animation-delay:-4s]" /></span>

      <div className="mx-auto w-full max-w-[96rem] px-4 py-4 sm:px-6 lg:px-12 lg:py-6">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <StatTile Icon={UsersThree} label="Total members" note={membersError ? "Could not load, refresh in a moment" : "Joined through our Telegram bot"}>
            <CountUp value={members} error={membersError} className="trust-number" />
          </StatTile>
          <StatTile Icon={Package} label="In stock" note="Genuine digital products">
            <CountUp value={inStock} className="" />
          </StatTile>
          {reviewMinutes ? (
            <StatTile Icon={ShieldCheck} label="Payment review" note="Every payment checked by a person">
              <CountUp value={reviewMinutes} suffix="min" className="" />
            </StatTile>
          ) : (
            <StatTile Icon={ShieldCheck} label="Payments" note="Every payment checked by a person">
              <span className="title-2">Owner checked</span>
            </StatTile>
          )}
          <div className="trust-card trust-card-accent grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 p-3">
            <DeliveryClock />
            <div className="min-w-0">
              <p className="caption-4 truncate uppercase tracking-wider text-primary">30 min delivery</p>
              <p className="title-4 mt-0.5">Guaranteed</p>
              <p className="caption-5 hidden text-muted-foreground sm:block">After payment confirmation</p>
            </div>
          </div>
        </div>

        {/* Delivery promise and refund policy: titles always visible, full wording one tap away */}
        <div className="trust-card mt-2 p-3 sm:p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <h2 id="delivery-title" className="title-3">Guaranteed delivery within 30 minutes</h2>
            <p className="caption-4 shrink-0 text-muted-foreground">
              <Link to="/terms" className="text-primary underline">Refund policy</Link>
            </p>
          </div>
          <ul className="mt-2 grid gap-1.5 md:grid-cols-3 md:gap-3">
            {PROMISE.map(({ Icon, title, body }) => (
              <li key={title} className="min-w-0">
                <details className="group">
                  <summary className="title-4 grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="inline-flex size-6 items-center justify-center rounded-md bg-accent text-primary"><Icon size={13} weight="bold" /></span>
                    <span className="min-w-0">{title}</span>
                    <CaretDown size={12} weight="bold" className="text-muted-foreground transition-transform duration-300 group-open:rotate-180" />
                  </summary>
                  <p className="caption-2 mt-1 pl-8 text-muted-foreground">{body}</p>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
