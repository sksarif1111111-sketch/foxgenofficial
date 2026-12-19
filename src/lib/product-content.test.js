import { describe, expect, it } from "bun:test";
import { cleanProductText, productSections, deliveryMethodLabel, supplierDetails } from "./product-content";

describe("product documentation", () => {
  it("removes supplier emoji IDs without dropping warranty or redemption rules", () => {
    expect(cleanProductText("{ce:5240241223632954241:🚫} No Warranty After Coupon Activation\n{ce:6206174450765796040:⚠️} Redeem within 7 days.")).toBe("No Warranty After Coupon Activation\nRedeem within 7 days.");
  });
  it("hides internal supplier settings but preserves meaningful specifications", () => {
    const text = "delivery type: auto\nmin qty: 1\nmax qty: 0\nunits per item: 1\norder cooldown sec: 0\npreorder delivery mode: full\nemoji: ✅\ncustom emoji id: 12345\nregion: Global\nSupported devices: 2\nRedeem within 7 days.";
    expect(supplierDetails(text)).toBe("region: Global\nSupported devices: 2\nRedeem within 7 days.");
    expect(productSections({ extra_sections: [{ title: "Supplier details", text }] })[0].text).toBe("## Additional information\nregion: Global\nSupported devices: 2\nRedeem within 7 days.");
    expect(productSections({ extra_sections: [{ title: "Supplier details", text: "max qty: 0\ncustom emoji id: 12345" }] })).toEqual([]);
  });
  it("cleans emoji numbering without losing numbers, currencies or the original meaning", () => {
    expect(cleanProductText("✅ Access for ₹150\n1️⃣ Sign in\n2️⃣ Activate your account 🎉")).toBe("Access for ₹150\n1. Sign in\n2. Activate your account");
  });
  it("routes only explicit headings and preserves coverage and steps", () => {
    const sections = productSections({ description: "Premium plan\nHow It Works:\nUse your own account.\nWarranty & Support:\n30 days\nWhat is not covered:\nAccount sharing", installation_instructions: "1️⃣ Sign in\n2️⃣ Enter the key" });
    expect(sections.map(s => s.id)).toEqual(["overview", "how", "activation", "warranty"]);
    expect(sections.find(s => s.id === "warranty").text).toContain("Account sharing");
    expect(sections.find(s => s.id === "activation").text).toContain("2. Enter the key");
  });
  it("does not manufacture empty warranty, usage or activation sections", () => {
    expect(productSections({ description: "Overview:\nPremium plan\nWarranty:" }).map(s => s.id)).toEqual(["overview"]);
    expect(productSections({})).toEqual([]);
  });
  it("renders the stored warranty label exactly without inventing coverage", () => {
    expect(productSections({ warranty_label: "30 days replacement" })).toEqual([{ id: "warranty", title: "Warranty & support", text: "## Warranty duration\n30 days replacement" }]);
  });
  it("does not infer a warranty from casual prose or turn instructions into delivery", () => {
    const sections = productSections({ description: "Ask whether a warranty is available.", installation_instructions: "Sign in to activate." });
    expect(sections.map(s => s.id)).toEqual(["overview", "activation"]);
  });
  it("preserves duration and configured renewal without inventing a monthly interval", () => {
    const overview = productSections({ duration_label: "18 Months", credits_per_interval: 100 })[0];
    expect(overview.text).toContain("18 Months");
    expect(overview.text).toContain("100");
    expect(overview.text).not.toContain("month");
    expect(deliveryMethodLabel("unknown")).toBeNull();
  });
  it("renders parsed requirements, activation steps, delivery time and policies", () => {
    const sections = productSections({
      requirements: ["Use your own email"],
      activation_steps: ["Open the invite", "Accept access"],
      delivery_time: "Within 30 minutes",
      important_notes: ["Do not share access"],
      replacement_policy: "Replacement only if access cannot be provided",
      extra_sections: [{ title: "Support", text: "Contact the store" }],
    });
    expect(sections.find(s => s.id === "activation").text).toContain("2. Accept access");
    expect(sections.find(s => s.id === "delivery").text).toContain("Within 30 minutes");
    expect(sections.find(s => s.id === "terms").text).toContain("Do not share access");
    expect(sections.find(s => s.id === "warranty").text).toContain("Replacement only if access cannot be provided");
    expect(sections.find(s => s.id === "overview").text).toContain("Contact the store");
  });
});