import { expect, test } from "bun:test";
import { parseProductDetails } from "./product-setup";

const sample = `Product Name: Aurora Pro 1 Month
Short Description: Premium AI workspace for your own email.
Duration: 1 Month
Warranty: Full replacement during plan
Delivery Format: Email activation
Delivery Time: Within 30 minutes
Activation Method: Own email activation
Features:
✓ Commercial use
✓ Priority access
• Private workspace
Activation Requirements:
- Use a valid Gmail address
- Keep the same email for the full plan
How to Activate:
1. Submit your email
2. Accept the invitation
3. Open your workspace
Important Note:
• Do not change the workspace owner
Replacement Policy:
Replacement only when access cannot be provided.
Custom Support:
Contact the store for help.`;

test("free parser extracts structured product fields", () => {
  const result = parseProductDetails(sample);
  expect(result.name).toBe("Aurora Pro 1 Month");
  expect(result.short_description).toBe("Premium AI workspace for your own email.");
  expect(result.duration_label).toBe("1 Month");
  expect(result.warranty_label).toBe("Full replacement during plan");
  expect(result.delivery_method).toBe("email_manual");
  expect(result.delivery_time).toBe("Within 30 minutes");
  expect(result.activation_method).toBe("own_email_activation");
  expect(result.features).toEqual(["Commercial use", "Priority access", "Private workspace"]);
  expect(result.requirements).toEqual(["Use a valid Gmail address", "Keep the same email for the full plan"]);
  expect(result.activation_steps).toEqual(["Submit your email", "Accept the invitation", "Open your workspace"]);
  expect(result.important_notes).toEqual(["Do not change the workspace owner"]);
  expect(result.extra_sections).toEqual([{ title: "Custom Support", text: "Contact the store for help." }]);
});

test("parser output contains no price or stock fields", () => {
  const result = parseProductDetails(sample);
  expect("price_usdt" in result).toBe(false);
  expect("price_inr" in result).toBe(false);
  expect("stock_quantity" in result).toBe(false);
  expect("stock_mode" in result).toBe(false);
});

test("short description is capped at 160 characters", () => {
  const result = parseProductDetails(`Short Description:\n${"word ".repeat(80)}`);
  expect(result.short_description.length).toBeLessThanOrEqual(160);
});

test("features are capped at six useful bullets", () => {
  const result = parseProductDetails(`Features:\n- one\n- two\n- three\n- four\n- five\n- six\n- seven`);
  expect(result.features).toHaveLength(6);
});

test("pasted lines that start with an emoji keep the whole emoji", () => {
  const out = parseProductDetails("Product Name: Demo\nFeatures:\n🔥 Fast delivery\n🚀 Instant setup\n🔹 Marker bullet");
  expect(JSON.stringify(out)).not.toMatch(/\\ud[89a-f][0-9a-f]{2}(?!\\ud[c-f])/i);
  expect(JSON.stringify(out)).toContain("Marker bullet");
});
