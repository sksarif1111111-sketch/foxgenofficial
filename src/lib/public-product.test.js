import { describe, expect, it, mock } from "bun:test";
import { publicExtraSections, publicProductContent, publicProductText } from "./public-product";
import { productSections } from "./product-content";
// Only the pure existing projection is exercised; any database access is an error.
mock.module("@/lib/hub.server", () => ({ db: { from: () => { throw new Error("Fixture must not access live data"); } }, getSettings: async () => ({}), logActivity: async () => {}, tg: async () => {} }));
const { shapeProduct, toCatalogProduct } = await import("./shop.server");
const fixture = {
  id: "00000000-0000-4000-8000-000000000001", name: "Example plan 3 Months | NW",
  duration_label: "3 Months", warranty_label: "No warranty", terms: "Do not share access.",
  description: "A three-month plan.\nDuration: 3 Months\nWarranty: No warranty\nRegion: Global\nDelivery Type: Auto / Instant",
  short_description: "Three-month plan. Instant delivery. No warranty.",
  installation_instructions: "Step 1: Open the invitation.\nStep 2: Accept access.",
  features: ["Use your own email", "Instant & automatic key delivery"], requirements: ["Keep your account secure"],
  activation_steps: ["Accept the invitation"], important_notes: ["Do not leave the team"],
  delivery_time: "Instant delivery", price_usdt: 4, price_inr: 410,
  availability: "in_stock", stock_mode: "tracked", stock_quantity: 5, min_per_order: 1, max_per_order: 5,
  delivery_method: "email_manual", extra_sections: [{ title: "Support", text: "Contact the store" }],
};
const markers = ["INTERNAL_ID_FIXTURE", "INTERNAL_RATE_FIXTURE", "INTERNAL_CONFIG_FIXTURE", "PRIVATE_NESTED_FIXTURE"];
const internals = { service_id: markers[0], supplier_rate: markers[1], config: { password: markers[3] }, supplier_content_locked: true, supplier_original_description: markers[2] };

describe("public product response boundary", () => {
  for (const source of ["manual", "reseller"]) it(`${source} fixture keeps plan, restrictions, prices and purchasing while omitting every internal field`, () => {
    const row = { ...fixture, ...internals, reseller_product_id: source === "reseller" ? "feed:fixture" : null,
      extra_sections: [...fixture.extra_sections,
        { title: "Supplier details", text: markers.join("\n") },
        { title: "Raw configuration", text: markers[2] },
        { title: "Support", text: "Contact the store", private: internals },
      ],
    };
    const before = JSON.stringify(row);
    const p = toCatalogProduct(shapeProduct(row, "website"));
    expect(p).not.toHaveProperty("supplier_content_locked");
    expect(p).not.toHaveProperty("supplier_original_description");
    const serialized = JSON.stringify(p);
    const rendered = JSON.stringify(productSections(p));
    for (const marker of markers) { expect(serialized.includes(marker)).toBe(false); expect(rendered.includes(marker)).toBe(false); }
    expect(p.extra_sections.every(s => Object.keys(s).sort().join() === "text,title")).toBe(true);
    expect(p.name).toBe(fixture.name); expect(p.duration_label).toBe("3 Months"); expect(p.warranty_label).toBe("No warranty");
    expect(p.description).toContain("Region: Global"); expect(p.description).toContain("We check your payment before delivery.");
    expect(p.short_description).toContain("No warranty."); expect(p.terms).toBe(fixture.terms);
    expect(p.important_notes).toEqual(fixture.important_notes); expect(p.activation_steps).toEqual(fixture.activation_steps);
    expect(p.installation_instructions).toBe(fixture.installation_instructions);
    expect(p.price_usdt).toBe(4); expect(p.price_inr).toBe(410); expect(p.min_units).toBe(1); expect(p.max_units).toBe(5); expect(p.purchasable).toBe(true);
    expect(p.delivery_method).toBe("email_manual"); expect(JSON.stringify(row)).toBe(before);
    const unavailable = toCatalogProduct(shapeProduct({ ...row, availability: "out_of_stock" }, "website"));
    expect(unavailable.purchasable).toBe(false); expect(unavailable.stock_label).toBe("Out of stock");
  });
  it("rejects nested objects and raw JSON in every public text/list/section field", () => {
    const content = publicProductContent({ short_description: internals, description: JSON.stringify(internals),
      features: [internals, "Customer feature"], requirements: [internals], activation_steps: [internals], important_notes: [internals],
      extra_sections: [{ title: "Support", text: internals }, { title: "Support", text: "Contact support", private: internals }],
      terms: internals, warranty_label: internals, installation_instructions: internals,
    });
    for (const marker of markers) expect(JSON.stringify(content).includes(marker)).toBe(false);
    expect(content.description).toBeNull(); expect(content.features).toEqual(["Customer feature"]);
    expect(content.extra_sections).toEqual([{ title: "Support", text: "Contact support" }]);
  });
  it("preserves human headings, warranty exclusions, feature details and URLs", () => {
    const text = "✅ Full access: GPT-4o\n✅ Private account\nRules:\n- Do not change the password\n- Warranty void if shared\nWarranty: 30 days\nWarranty void if:\n- You change email\n- You share login\nVisit https://example.com/activate";
    expect(publicProductText(text)).toBe(text);
    expect(publicExtraSections([{ title: "Private config", text: "INTERNAL_CONFIG_FIXTURE" }])).toEqual([]);
  });
  it("does not rewrite product capabilities, auto-pay requirements, abbreviations or warranty exclusions", () => {
    const text = "Instant voice cloning\nAutomation tools included\nAutopay setup required\nWarranty will instantly end if you change the email.\nFW, NW and 25DW require owner confirmation.";
    expect(publicProductText(text)).toBe(text);
  });
});

describe("supplier text shown to customers", () => {
  const supplier = [
    "✔️ Format: Email | Password | 2FA",
    "✔️ Lưu ý:",
    "✔️ Khách login dính Device vui lòng sử dụng tab ẩn danh + proxy",
    "✔️ 📦 Cần số lượng lớn liên hệ riêng cho em.",
    "💰 Special Pricing for Bulk Orders",
    "✔️ 💼 Bulk / Reseller API: Automate redemptions via example.test/docs",
    "• Warranty: 1 Month",
    "• Please check the account immediately after receiving it.",
    "• Please check the account immediately after receiving it.",
    "• After 30 minutes, no claims or complaints will be accepted (applies to all buyers & resellers).",
  ].join("\n");
  const shown = publicProductText(supplier);
  it("hides untranslated foreign-language lines behind one notice and never guesses a translation", () => {
    expect(shown).not.toMatch(/Lưu ý|Khách|liên hệ/);
    expect(shown.split("More conditions apply to this product.").length).toBe(2);
  });
  it("removes supplier sales pitches but keeps real conditions and restrictions", () => {
    expect(shown).not.toMatch(/Special Pricing|Reseller API/);
    expect(shown).toContain("Format: Email | Password | 2FA");
    expect(shown).toContain("Warranty: 1 Month");
    expect(shown).toContain("no claims or complaints will be accepted");
  });
  it("shows a repeated paragraph once", () => {
    expect(shown.split("Please check the account immediately").length).toBe(2);
  });
  it("leaves ordinary English text exactly as written", () => {
    const english = "Use your own email.\nCafé and naïve spellings stay.\nShort line\nShort line";
    expect(publicProductText(english)).toBe(english);
  });
});
