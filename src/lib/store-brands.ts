/**
 * Brand groups for the Telegram catalogue, derived from product names so new supplier products
 * are sorted without manual tagging. Order matters: the first matching rule wins.
 * Ids stay at 10 characters or fewer because they travel inside Telegram's 64-byte button data.
 */
const RULES: Array<[id: string, label: string, emoji: string, match: RegExp]> = [
  ["chatgpt", "ChatGPT", "🤖", /chat\s?gpt|codex|openai/i],
  ["claude", "Claude", "🧠", /claude|anthropic/i],
  ["gemini", "Gemini AI", "✨", /gemini|google|veo\s?3/i],
  ["lovable", "Lovable", "💜", /lovable/i],
  ["muse", "Muse AI", "🎼", /muse ai/i],
  ["grok", "Grok", "⚡", /gro\.?k/i],
  ["canva", "Canva", "🎨", /canva/i],
  ["capcut", "CapCut", "🎬", /capcut/i],
  ["adobe", "Adobe", "🅰️", /adobe/i],
  ["youtube", "YouTube", "▶️", /youtube/i],
  ["prime", "Amazon Prime", "📦", /\bprime\b/i],
  ["spotify", "Spotify", "🎧", /spotify/i],
  ["netflix", "Netflix", "🍿", /netflix/i],
  ["applemusic", "Apple Music", "🍎", /apple music/i],
  ["crunchy", "Crunchyroll", "🍥", /crunchyroll/i],
  ["ott", "OTT & Music", "📺", /\bsony\b|zee\s?5|hotstar|^hs\b|gaana|pocket fm|disney/i],
  ["vpn", "VPN", "🛡", /vpn|surfshark/i],
  ["mail", "Outlook & Hotmail", "📧", /outlook|hotmail|gmail/i],
  ["microsoft", "Microsoft", "🪟", /microsoft|office 365|windows/i],
  ["linkedin", "LinkedIn", "💼", /linkedin/i],
  ["notion", "Notion", "📝", /notion/i],
  ["figma", "Figma", "🎯", /figma/i],
  ["framer", "Framer", "🖼", /framer/i],
  ["bolt", "Bolt.new", "🔩", /\bbolt\b/i],
  ["replit", "Replit", "🌀", /replit/i],
  ["cursor", "Cursor", "🖱", /cursor/i],
  ["github", "GitHub", "🐙", /github/i],
  ["jetbrains", "JetBrains", "🧰", /jetbrains/i],
  ["n8n", "n8n", "🔗", /\bn8n\b/i],
  ["supabase", "Supabase", "🟢", /supabase/i],
  ["railway", "Railway", "🚆", /railway/i],
  ["render", "Render", "☁️", /^render\b/i],
  ["resend", "Resend", "✉️", /resend/i],
  ["linear", "Linear", "📐", /\blinear\b/i],
  ["posthog", "PostHog", "🦔", /posthog/i],
  ["warp", "Warp", "🚀", /\bwarp\b/i],
  ["jam", "Jam", "🍓", /^jam\b/i],
  ["intercom", "Intercom", "💬", /intercom/i],
  ["airtable", "Airtable", "📊", /airtable/i],
  ["mobbin", "Mobbin", "📱", /mobbin/i],
  ["magicpat", "Magic Patterns", "🪄", /magic\s?patterns/i],
  ["gumloop", "Gumloop", "➰", /gumloop/i],
  ["arize", "Arize AI", "📈", /arize/i],
  ["granola", "Granola AI", "🥣", /granola/i],
  ["gamma", "Gamma", "🟣", /gamma/i],
  ["manus", "Manus", "✋", /manus/i],
  ["wispr", "Wispr Flow", "🎙", /wispr/i],
  ["heygen", "HeyGen", "🧑‍💻", /heygen/i],
  ["eleven", "ElevenLabs", "🔊", /eleven\s?lab|elevenreader/i],
  ["kling", "Kling AI", "🎞", /kling/i],
  ["runway", "Runway", "🛫", /runway/i],
  ["suno", "Suno", "🎵", /\bsuno\b/i],
  ["higgsfield", "Higgsfield", "🎥", /higgsfield/i],
  ["venice", "Venice AI", "🎭", /venice/i],
  ["openart", "OpenArt", "🖌", /openart/i],
  ["photoroom", "Photoroom", "📸", /photoroom/i],
  ["picsart", "Picsart", "🖍", /picsart/i],
  ["filmora", "Filmora", "🎦", /filmora/i],
  ["vidiq", "vidIQ", "📹", /vidiq/i],
  ["pangram", "Pangram", "🔎", /pangram/i],
  ["grammarly", "Grammarly", "✍️", /grammarly/i],
  ["coursera", "Coursera", "🎓", /coursera/i],
  ["udemy", "Udemy", "📚", /udemy/i],
  ["duolingo", "Duolingo", "🦉", /duolingo/i],
  ["autodesk", "Autodesk", "📏", /autodesk|fusion 360/i],
  ["readwise", "Readwise", "📖", /readwise/i],
  ["chatprd", "ChatPRD", "📋", /chatprd/i],
  ["factory", "Factory AI", "🏭", /factory ai/i],
  ["supercut", "Supercut", "✂️", /supercut/i],
];

export const OTHER_BRAND = { id: "other", label: "More software", emoji: "🧩" } as const;
export type StoreBrand = { id: string; label: string; emoji: string };

const BRANDS: StoreBrand[] = RULES.map(([id, label, emoji]) => ({ id, label, emoji }));

/** Brand group of one product name; unknown names fall into "More software". */
export function brandOf(name: string): StoreBrand {
  const index = RULES.findIndex((rule) => rule[3].test(name));
  return BRANDS[index] ?? OTHER_BRAND;
}

export function brandById(id: string): StoreBrand | null {
  return id === OTHER_BRAND.id ? OTHER_BRAND : BRANDS.find((brand) => brand.id === id) ?? null;
}

/** Brands that have at least one listed product, biggest first, "More software" always last. */
export function brandGroups(names: string[]): Array<StoreBrand & { count: number }> {
  const counts = new Map<string, number>();
  for (const name of names) { const id = brandOf(name).id; counts.set(id, (counts.get(id) ?? 0) + 1); }
  const order = new Map(BRANDS.map((brand, index) => [brand.id, index]));
  return [...counts]
    .map(([id, count]) => ({ ...(brandById(id) ?? OTHER_BRAND), count }))
    .sort((a, b) => Number(a.id === OTHER_BRAND.id) - Number(b.id === OTHER_BRAND.id) || b.count - a.count || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** A typed search finds a product by its name or by its brand ("google" finds Gemini). */
export function matchesSearch(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (name.toLowerCase().includes(q)) return true;
  const brand = brandOf(name);
  if (brand.id === OTHER_BRAND.id) return false;
  const rule = RULES.find((item) => item[0] === brand.id);
  return brand.label.toLowerCase().includes(q) || (q.length >= 3 && Boolean(rule?.[3].test(q)));
}
