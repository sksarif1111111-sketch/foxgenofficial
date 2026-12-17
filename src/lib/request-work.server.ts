import { AsyncLocalStorage } from "node:async_hooks";

type RequestWork = { waitUntil?: (work: Promise<unknown>) => void; scheduled: Set<string> };
const storage = new AsyncLocalStorage<RequestWork>();

type WaitUntil = (work: Promise<unknown>) => void;

/** The hosting runtime hands the lifetime extension over on the request itself; older runtimes pass it as ctx. */
function lifetimeOf(source: unknown): WaitUntil | null {
  if (!source || typeof source !== "object" || !("waitUntil" in source)) return null;
  const waitUntil = source.waitUntil;
  return typeof waitUntil === "function" ? (work) => { (waitUntil as WaitUntil).call(source, work); } : null;
}

/** Bind background work to the owning HTTP request, never a module-level promise. */
export function withRequestWork<T>(ctx: unknown, run: () => T, request?: unknown): T {
  const waitUntil = lifetimeOf(request) ?? lifetimeOf(ctx);
  return storage.run({ scheduled: new Set(), ...(waitUntil ? { waitUntil } : {}) }, run);
}

export async function scheduleRequestWork(key: string, run: () => Promise<unknown>): Promise<void> {
  const context = storage.getStore();
  if (context?.scheduled.has(key)) return;
  context?.scheduled.add(key);
  const work = run().catch(error => console.error(`${key} background work failed`, error instanceof Error ? error.message : error));
  if (context?.waitUntil) context.waitUntil(work);
  else await work; // Dev/test runtimes without a lifetime extension must finish before returning.
}