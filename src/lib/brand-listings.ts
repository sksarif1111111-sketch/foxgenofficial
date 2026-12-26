/** Public comparison pages. Match the product itself, not every service from the same company.
 * Do not use the Telegram groups here (e.g. those also put Codex under ChatGPT). */
const BRANDS = [
  {
    id: "chatgpt", label: "ChatGPT", match: /\bchat\s?gpt\b/i,
    title: "ChatGPT plans and subscriptions",
    guide: "Compare the plan name and duration. Check whether each listing is a subscription, a code or another type of access before ordering.",
  },
  {
    id: "gemini", label: "Gemini", match: /\bgemini\b/i,
    title: "Gemini AI plans and subscriptions",
    guide: "Compare the plan length and activation method. Check eligibility and account requirements, especially for student offers.",
  },
  {
    id: "lovable", label: "Lovable", match: /\blovable\b/i,
    title: "Lovable plans and tools",
    guide: "Check whether you are choosing workspace access, credits or an extension. For credits, compare the amount and when it renews.",
  },
  {
    id: "claude", label: "Claude", match: /\bclaude\b/i,
    title: "Claude plans and access options",
    guide: "Check whether you need chat or API access. Compare the usage allowance and expiry date in each listing.",
  },
  {
    id: "cursor", label: "Cursor", match: /\bcursor\b/i,
    title: "Cursor plans and subscriptions",
    guide: "Compare the plan length and usage limits. Check which account you need to use for activation.",
  },
  {
    id: "canva", label: "Canva", match: /\bcanva\b/i,
    title: "Canva plans and subscriptions",
    guide: "Compare individual and team access details. Check the duration and which email address is needed for activation.",
  },
  {
    id: "prime-video", label: "Amazon Prime", match: /\b(?:amazon\s+prime(?:\s+video)?|prime\s+video)\b/i,
    title: "Amazon Prime and Prime Video plans",
    guide: "Check whether a listing covers streaming only or a wider membership. Review the region, devices and access period.",
  },
  {
    id: "spotify", label: "Spotify", match: /\bspotify\b/i,
    title: "Spotify plans and subscriptions",
    guide: "Compare the subscription length and account requirements. Check the supported country and activation instructions.",
  },
  {
    id: "youtube", label: "YouTube", match: /\byou\s?tube\b/i,
    title: "YouTube plans and subscriptions",
    guide: "Compare the plan type and duration. Check region and account eligibility before selecting a plan.",
  },
] as const;

export function brandListing(id: string | undefined) {
  return BRANDS.find((brand) => brand.id === id);
}

/** Only promote a comparison when shoppers can choose between distinct listings. */
export function comparisonBrands(products: ReadonlyArray<{ name: string }>) {
  return BRANDS.filter(({ match }) => {
    const names = new Set<string>();
    for (const { name } of products) {
      if (match.test(name)) names.add(name.trim().toLowerCase().replace(/\s+/g, " "));
      if (names.size >= 2) return true;
    }
    return false;
  }).map(({ id, label }) => ({ id, label }));
}
