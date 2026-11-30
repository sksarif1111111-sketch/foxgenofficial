import { AsyncLocalStorage } from "node:async_hooks";

type RequestWork = { waitUntil?: (work: Promise<unknown>) => void; scheduled: Set<string> };
const storage = new AsyncLocalStorage<RequestWork>();

/** Bind background work to the owning HTTP request, never a module-level promise. */
export function withRequestWork<T>(ctx: unknown, run: () => T): T {
  const context = ctx && typeof ctx === "object" && "waitUntil" in ctx && typeof ctx.waitUntil === "function"
    ? ctx as { waitUntil: (work: Promise<unknown>) => void } : null;
  return storage.run({ scheduled: new Set(), ...(context ? { waitUntil: context.waitUntil.bind(context) } : {}) }, run);
}

export async function scheduleRequestWork(key: string, run: () => Promise<unknown>): Promise<void> {
  const context = storage.getStore();
  if (context?.scheduled.has(key)) return;
  context?.scheduled.add(key);
  const work = run().catch(error => console.error(`${key} background work failed`, error instanceof Error ? error.message : error));
  if (context?.waitUntil) context.waitUntil(work);
  else await work; // Dev/test runtimes without a lifetime extension must finish before returning.
}