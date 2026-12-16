import { wellFormedText } from "./product-form";
export type ActivationMethod = "ready_made_account" | "own_email_activation" | "redeem_link" | "invite" | "license_key";
export type ExtraProductSection = { title: string; text: string };

export type ProductSetupResult = {
  name: string;
  short_description: string;
  description: string;
  duration_label: string;
  warranty_label: string;
  delivery_time: string;
  delivery_method: string;
  activation_method: ActivationMethod | "";
  features: string[];
  requirements: string[];
  activation_steps: string[];
  important_notes: string[];
  replacement_policy: string;
  terms: string;
  extra_sections: ExtraProductSection[];
};

type Section = keyof ProductSetupResult | "extra";

const HEADINGS: Array<[Section, RegExp]> = [
  ["name", /^(?:product|product name|name|short name)$/],
  ["short_description", /^(?:short description|tagline|summary)$/],
  ["description", /^(?:full description|description|product description|overview|about(?: this product)?)$/],
  ["duration_label", /^(?:duration|validity|plan duration|subscription duration)$/],
  ["warranty_label", /^(?:warranty|warranty duration|warranty information)$/],
  ["delivery_time", /^(?:delivery time|delivery speed|estimated delivery)$/],
  ["delivery_method", /^(?:delivery format|delivery method|delivery type|format)$/],
  ["activation_method", /^(?:activation method|activation type)$/],
  ["features", /^(?:features|feature|benefits|what you get|included|highlights)$/],
  ["requirements", /^(?:requirements|activation requirements|account requirements|what you need)$/],
  ["activation_steps", /^(?:activation steps|how to activate|activation guide|installation steps|setup steps|instructions)$/],
  ["important_notes", /^(?:important notes?|notes?|please note|remember)$/],
  ["replacement_policy", /^(?:replacement policy|replacement|refund policy)$/],
  ["terms", /^(?:terms|terms and conditions|conditions|important terms)$/],
];

const clean = (value: string) => value.replace(/\r\n?/g, "\n").replace(/[\t ]+/g, " ").trim();
const bullet = (value: string) => clean(value).replace(/^(?:[-*•▪✓✔✅🔹🔸]|\d+[.)])\s*/u, "").trim();
const heading = (line: string) => clean(line).replace(/^#{1,6}\s*/, "").replace(/^\*\*|\*\*$/g, "").replace(/:$/, "").trim().toLowerCase();
const clip = (value: string, max: number) => {
  if (value.length <= max) return value;
  // Cut by whole characters so an emoji is never left as half a character (the database rejects that).
  const part = Array.from(value).slice(0, max + 1).join("").slice(0, max + 1);
  const space = part.lastIndexOf(" ");
  return `${wellFormedText(space > 0 ? part.slice(0, space) : part.slice(0, max)).trim()}…`;
};
// Lines are clipped to what the product editor can save, so applying a paste never blocks the save.
const list = (items: string[], max: number, length = 500) => items.map(bullet).filter(Boolean).slice(0, max).map((item) => clip(item, length - 1));

function activation(value: string): ActivationMethod | "" {
  const v = value.toLowerCase();
  if (/ready.?made|provided account|login details/.test(v)) return "ready_made_account";
  if (/own.?email|customer.?email|buyer.?email/.test(v)) return "own_email_activation";
  if (/redeem|redemption/.test(v)) return "redeem_link";
  if (/invite|invitation/.test(v)) return "invite";
  if (/licen[cs]e|activation key|product key/.test(v)) return "license_key";
  return "";
}

function delivery(value: string): string {
  const v = value.toLowerCase();
  if (!v) return "";
  if (/telegram/.test(v)) return "telegram";
  if (/licen[cs]e|key/.test(v)) return "license_key";
  if (/download|file/.test(v)) return "download";
  if (/manual/.test(v)) return "manual";
  return "email_manual";
}

/** Free deterministic parser: no network, AI, price or stock fields. */
export function parseProductDetails(raw: string): ProductSetupResult {
  const lines = clean(raw).split("\n");
  const text: Partial<Record<Section, string[]>> = {};
  const extras: ExtraProductSection[] = [];
  let active: Section = "description";
  let extraTitle = "";
  for (const original of lines) {
    const line = clean(original);
    if (!line) continue;
    const inline = /^([^:]{2,60}):\s*(.+)$/.exec(line);
    const inlineMatch = inline ? HEADINGS.find(([, pattern]) => pattern.test(heading(inline[1] ?? ""))) : undefined;
    if (inlineMatch && inline) {
      active = inlineMatch[0];
      extraTitle = "";
      (text[active] ??= []).push(inline[2] ?? "");
      continue;
    }
    const key = heading(line);
    const matched = HEADINGS.find(([, pattern]) => pattern.test(key));
    if (matched) {
      active = matched[0];
      extraTitle = "";
      text[active] ??= [];
      continue;
    }
    if (/^[A-Za-z][A-Za-z &/]{2,45}:$/.test(line)) {
      active = "extra";
      extraTitle = line.slice(0, -1).trim();
      extras.push({ title: extraTitle, text: "" });
      continue;
    }
    if (active === "extra") {
      const current = extras[extras.length - 1];
      if (current) current.text = `${current.text}${current.text ? "\n" : ""}${line}`;
      continue;
    }
    (text[active] ??= []).push(line);
  }

  const one = (key: Section) => (text[key] ?? []).join(" ").trim();
  const many = (key: Section) => (text[key] ?? []).join("\n").trim();
  const description = many("description");
  const short = one("short_description") || description.split("\n")[0] || "";
  const features = list(text.features ?? [], 6, 200);
  // Supplier sheets often start bullets immediately, without a Features heading.
  if (!features.length) {
    const leading = (text.description ?? []).filter((line) => /^(?:[-*•▪✓✔✅🔹🔸]|\d+[.)])\s*/.test(line));
    features.push(...list(leading, 6, 200));
  }
  return {
    name: clip(one("name"), 120),
    short_description: clip(short, 160),
    description: clip(description, 4000),
    duration_label: clip(one("duration_label"), 60),
    warranty_label: clip(one("warranty_label"), 120),
    delivery_time: clip(one("delivery_time"), 80),
    delivery_method: delivery(one("delivery_method")),
    activation_method: activation(one("activation_method") || many("requirements")),
    features,
    requirements: list(text.requirements ?? [], 10),
    activation_steps: list(text.activation_steps ?? [], 12),
    important_notes: list(text.important_notes ?? [], 10),
    replacement_policy: clip(many("replacement_policy"), 2000),
    terms: clip(many("terms"), 2000),
    extra_sections: extras.filter((section) => section.title.trim() && section.text.trim()).slice(0, 8).map((section) => ({ title: clip(section.title.trim(), 79), text: clip(section.text.trim(), 2999) })),
  };
}

const SETUP_FILL_KEYS = ["features", "requirements", "activation_steps", "important_notes", "extra_sections", "duration_label", "warranty_label", "replacement_policy", "delivery_time", "activation_method", "terms"] as const;
const isEmpty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);
/** Fields the parser found in a saved description that are still empty on the product. Never touches name, price or stock. */
export function planSetupFill(row: Record<string, unknown>): Record<string, unknown> {
  const description = typeof row["description"] === "string" ? row["description"] : "";
  if (!description.trim()) return {};
  const parsed = parseProductDetails(description) as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const key of SETUP_FILL_KEYS) if (isEmpty(row[key]) && !isEmpty(parsed[key])) patch[key] = parsed[key];
  return patch;
}
