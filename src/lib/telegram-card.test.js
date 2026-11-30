import { expect, test } from "bun:test";
import { botProductCard, statsLine } from "./telegram-catalogue";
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
