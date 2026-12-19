import { MAX_ORDER_UNITS } from "./telegram-marketplace.policy";

export type CartLine = { id: string; quantity: number };
type Limits = { min_units: number; max_units: number };
const key = "foxy:cart:v1";
const productId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function validUnits(n: number, limits: Limits) {
  return Number.isSafeInteger(n) && n >= Math.max(limits.min_units, 1)
    && n <= Math.min(limits.max_units, MAX_ORDER_UNITS);
}

export function parseCart(value: string | null): CartLine[] {
  if (!value) return [];
  try {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return [];
    const lines = new Map<string, CartLine>();
    for (const item of list) {
      if (!item || typeof item.id !== "string" || !productId.test(item.id)
        || !validUnits(item.quantity, { min_units: 1, max_units: MAX_ORDER_UNITS })) continue;
      lines.set(item.id, { id: item.id, quantity: item.quantity });
    }
    return [...lines.values()];
  } catch {
    return [];
  }
}

// One tab, no customer information or stale prices. Only the server can accept an order.
const empty: CartLine[] = [];
let items: CartLine[] | undefined;
const listeners = new Set<() => void>();
export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const serverCart = () => empty;

export function cartItems() {
  if (typeof window === "undefined") return empty;
  if (!items) {
    try { items = parseCart(window.sessionStorage.getItem(key)); }
    catch { items = []; }
  }
  return items;
}

function save(lines: CartLine[]) {
  items = lines;
  try { window.sessionStorage.setItem(key, JSON.stringify(lines)); }
  catch { /* Keep the selection in memory when storage is blocked. */ }
  listeners.forEach(listener => listener());
}

export function setCartUnits(product: Limits & { id: string }, quantity: number) {
  if (!productId.test(product.id) || !validUnits(quantity, product)) return;
  const current = cartItems();
  const line = { id: product.id, quantity };
  save(current.some(item => item.id === product.id)
    ? current.map(item => item.id === product.id ? line : item)
    : [...current, line]);
}

export function removeCartLine(id: string) {
  save(cartItems().filter(item => item.id !== id));
}

// Changing the quantity during checkout should not discard an unpurchased balance.
export function consumeCartLine(id: string, quantity: number) {
  const line = cartItems().find(item => item.id === id);
  if (!line || !Number.isSafeInteger(quantity) || quantity < 1) return;
  if (line.quantity <= quantity) removeCartLine(id);
  else save(cartItems().map(item => item.id === id ? { id, quantity: item.quantity - quantity } : item));
}
