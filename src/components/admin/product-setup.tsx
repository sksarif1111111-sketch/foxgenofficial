import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { parseProductDetails, type ProductSetupResult } from "@/lib/product-setup";
import { productSections } from "@/lib/product-content";

export type ProductSetupDraft = {
  name: string;
  short_description: string;
  description: string;
  features: string;
  terms: string;
  duration_label: string;
  warranty_label: string;
  delivery_method: string;
  installation_instructions: string;
  activation_method: string;
  delivery_time: string;
  requirements: string;
  activation_steps: string;
  important_notes: string;
  replacement_policy: string;
  extra_sections: Array<{ title: string; text: string }>;
  price_usdt: string;
  price_inr: string;
  stock_quantity: string;
  availability: string;
};

export function ProductPasteSetup({ draft, onApply }: { draft: ProductSetupDraft; onApply: (result: ProductSetupResult) => void }) {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<ProductSetupResult | null>(null);
  const [error, setError] = useState("");
  const sections = useMemo(() => preview ? productSections({
    description: preview.description,
    features: preview.features,
    duration_label: preview.duration_label,
    warranty_label: preview.warranty_label,
    delivery_time: preview.delivery_time,
    requirements: preview.requirements,
    activation_steps: preview.activation_steps,
    important_notes: preview.important_notes,
    replacement_policy: preview.replacement_policy,
    terms: preview.terms,
    extra_sections: preview.extra_sections,
    installation_instructions: draft.installation_instructions,
  }) : [], [draft.installation_instructions, preview]);

  const parse = () => {
    setError("");
    if (raw.trim().length < 10) { setError("Paste the full product details first."); return; }
    if (raw.length > 10000) { setError("Keep pasted details within 10,000 characters."); return; }
    setPreview(parseProductDetails(raw));
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-4">
      <div>
        <p className="font-semibold">Paste & Setup <span className="ml-2 rounded-full bg-success/10 px-2 py-0.5 text-xs text-success">Free · no AI</span></p>
        <p className="mt-1 text-xs text-muted-foreground">Nothing is saved automatically. Parsing never changes price, stock or publication settings.</p>
      </div>
      <textarea
        aria-label="Paste full product details"
        value={raw}
        onChange={(event) => { setRaw(event.target.value); setPreview(null); setError(""); }}
        rows={8}
        maxLength={10000}
        placeholder="Product Name: …&#10;Duration: …&#10;Warranty: …&#10;Delivery Format: …&#10;Features:&#10;✓ …"
        className="w-full rounded-xl border border-border bg-background p-3 text-sm"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={parse} disabled={!raw.trim()}>⚡ Preview free setup</Button>
        <span className="text-xs text-muted-foreground">{raw.length.toLocaleString()}/10,000</span>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {preview && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Website preview</p>
              <h4 className="mt-3 text-lg font-bold">{preview.name || draft.name || "Product name"}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{preview.short_description || "No short description"}</p>
              <p className="mt-3 font-bold">{draft.price_inr ? `₹${draft.price_inr}` : draft.price_usdt ? `$${draft.price_usdt}` : "Price unchanged"}</p>
              <p className="text-xs text-muted-foreground">Stock unchanged · {draft.stock_quantity || draft.availability}</p>
              <div className="mt-4 space-y-3 text-sm">
                {sections.map((section) => <div key={section.id}><p className="font-semibold">{section.title}</p><p className="mt-1 whitespace-pre-line text-muted-foreground">{section.text}</p></div>)}
              </div>
            </section>
            <section className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Telegram bot card preview</p>
              <div className="mt-3 rounded-lg bg-muted p-3 text-sm whitespace-pre-line">
                <b>{preview.name || draft.name || "Product name"}</b>{"\n"}
                {preview.short_description}{"\n\n"}
                {preview.duration_label && `Duration: ${preview.duration_label}\n`}
                {preview.warranty_label && `Warranty: ${preview.warranty_label}\n`}
                {preview.delivery_time && `Delivery: ${preview.delivery_time}\n`}
                {preview.features.length > 0 && `\nFeatures:\n${preview.features.map((item) => `✓ ${item}`).join("\n")}\n`}
                {preview.activation_steps.length > 0 && `\nActivation:\n${preview.activation_steps.map((item, index) => `${index + 1}. ${item}`).join("\n")}`}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs"><span className="rounded-md border border-border py-2">1</span><span className="rounded-md border border-border py-2">2</span><span className="rounded-md border border-border py-2">5</span><span className="rounded-md border border-border py-2">10</span></div>
              <p className="mt-2 text-xs text-muted-foreground">Actual bot messages remain capped at Telegram's safe text limit.</p>
            </section>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => onApply(preview)}>Apply to editor</Button>
            <Button type="button" variant="ghost" onClick={() => setPreview(null)}>Discard preview</Button>
          </div>
        </div>
      )}
    </div>
  );
}
