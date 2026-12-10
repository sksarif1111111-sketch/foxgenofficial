import { expect, test } from "bun:test";
import { botProductCard, productNotice, statsLine } from "./telegram-catalogue";
import { replyMenuCommand } from "./telegram-navigation";
import { planSetupFill } from "./product-setup";

const base = { name: "Aurora Pro", price_usdt: 5, price_inr: null, stock_label: "In stock", purchasable: true, short_description: null, duration_label: "1 Month", warranty_label: "Full", delivery_method: "telegram", activation_method: "own_email_activation", requires_buyer_email: false, features: ["Fast"], activation_steps: ["Open link"], requirements: [], important_notes: ["Keep safe"], replacement_policy: "7 days" };

test("card uses an expandable quote and fits Telegram's 4096 limit", () => {
  const long = { ...base, features: Array.from({ length: 400 }, (_, i) => `Feature number ${i} with text`) };
  const card = botProductCard(long, "USD", null);
  expect(card.length).toBeLessThanOrEqual(4096);
  expect(card).toContain("<blockquote expandable>");
  expect(card.endsWith("</blockquote>")).toBe(true);
});
test("stats show only real sales and ratings", () => {
  expect(statsLine({ sold: 0, ratingAvg: null, ratingCount: 0 })).toBe("");
  expect(statsLine({ sold: 12, ratingAvg: 4.75, ratingCount: 3 })).toBe("🔥 12 sold · ⭐ 4.8 (3)");
});
test("reply menu labels map to existing actions", () => {
  expect(replyMenuCommand("🛍 Shop All")).toBe("/shop");
  expect(replyMenuCommand("📜 Order History")).toBe("/myorders");
  expect(replyMenuCommand("hello")).toBe(null);
});
test("setup all fills only empty fields, never price or stock", () => {
  const patch = planSetupFill({ description: "Duration: 1 Month\nFeatures:\n- Fast\n- Safe", duration_label: "3 Months", features: [], price_usdt: 5 });
  expect(patch["duration_label"]).toBeUndefined();
  expect(patch["features"]).toEqual(["Fast", "Safe"]);
  expect(Object.keys(patch)).not.toContain("price_usdt");
});
test("a supplier's full step-by-step details, with every link, are shown and its delivery claim is replaced", () => {
  const description = "Product Name: 50$ API Claude - 30 Days\nDuration: 30 Days\n 📦Delivery Type: Auto / Instant\n\nActivation & API Key: https://fableaiapi.com\nBase URL:  https://api.fableaiapi.com\nHow to activate:\n1️⃣ Sign up at https://fableaiapi.com";
  const card = botProductCard({ ...base, features: [], activation_steps: [], important_notes: [], replacement_policy: null, description, short_description: description.slice(0, 160) }, "USD", null);
  expect(card).toContain("Activation &amp; API Key: https://fableaiapi.com");
  expect(card).toContain("Base URL: https://api.fableaiapi.com");
  expect(card).toContain("1️⃣ Sign up at https://fableaiapi.com");
  expect(card).not.toContain("Auto / Instant");
  expect(card).toContain("<blockquote>Product Name: 50$ API Claude - 30 Days");
});
test("price notices read as a new update, never as an increase or a drop", () => {
  for (const kind of ["product_price_up", "product_price_down"]) {
    const text = productNotice(kind, { name: "Gemini Plus", price_usdt: 0.65, price_inr: 65 }, 12);
    expect(text).toContain("NEW UPDATE");
    expect(text).toContain("₹65 INR · $0.65 USD");
    expect(text.toLowerCase()).not.toMatch(/increas|drop|was \$/);
  }
});
test("almost gone and back in stock notices show the real remaining units", () => {
  expect(productNotice("product_low", { name: "Amazon Prime 6M", price_usdt: 1.7, price_inr: 170 }, 1)).toContain("🚨 <b>ALMOST GONE</b>\n🔥 <b>Just 1 left</b> in stock");
  expect(productNotice("product_back", { name: "Claude API", price_usdt: 0.59, price_inr: 59 }, 119)).toContain("📦 In stock: <b>119 ready</b>");
  expect(productNotice("product_out", { name: "Claude API", price_usdt: 0.59, price_inr: 59 }, 0)).toContain("Sold out");
});
